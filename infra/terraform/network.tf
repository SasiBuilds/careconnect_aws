data "aws_availability_zones" "available" {
  state = "available"
}

locals {
  name_prefix = "${var.project_name}-${var.environment}"
  azs         = slice(data.aws_availability_zones.available.names, 0, 2)
  use_nat     = var.enable_vpc_network && var.enable_nat_gateway
  nat_count   = local.use_nat ? (var.single_nat_gateway ? 1 : 2) : 0
}

resource "aws_vpc" "main" {
  count                = var.enable_vpc_network ? 1 : 0
  cidr_block           = var.vpc_cidr
  enable_dns_hostnames = true
  enable_dns_support   = true

  tags = {
    Name = "${local.name_prefix}-vpc"
  }
}

resource "aws_internet_gateway" "igw" {
  count  = var.enable_vpc_network ? 1 : 0
  vpc_id = aws_vpc.main[0].id

  tags = {
    Name = "${local.name_prefix}-igw"
  }
}

# Public subnets (Application Load Balancer, optional NAT Gateway, or low-cost ECS without NAT)
resource "aws_subnet" "public" {
  count                   = var.enable_vpc_network ? 2 : 0
  vpc_id                  = aws_vpc.main[0].id
  cidr_block              = cidrsubnet(var.vpc_cidr, 8, count.index)
  availability_zone       = local.azs[count.index]
  map_public_ip_on_launch = false

  tags = {
    Name = "${local.name_prefix}-public-${local.azs[count.index]}"
    Tier = "public"
  }
}

# Private application subnets (used when enable_nat_gateway=true)
resource "aws_subnet" "private_app" {
  count             = var.enable_vpc_network ? 2 : 0
  vpc_id            = aws_vpc.main[0].id
  cidr_block        = cidrsubnet(var.vpc_cidr, 8, count.index + 10)
  availability_zone = local.azs[count.index]

  tags = {
    Name = "${local.name_prefix}-private-app-${local.azs[count.index]}"
    Tier = "private-app"
  }
}

# Private database subnets (Amazon RDS PostgreSQL — no internet route)
resource "aws_subnet" "private_db" {
  count             = var.enable_vpc_network ? 2 : 0
  vpc_id            = aws_vpc.main[0].id
  cidr_block        = cidrsubnet(var.vpc_cidr, 8, count.index + 20)
  availability_zone = local.azs[count.index]

  tags = {
    Name = "${local.name_prefix}-private-db-${local.azs[count.index]}"
    Tier = "private-db"
  }
}

resource "aws_eip" "nat" {
  count  = local.nat_count
  domain = "vpc"

  tags = {
    Name = "${local.name_prefix}-nat-eip-${count.index}"
  }
}

resource "aws_nat_gateway" "nat" {
  count         = local.nat_count
  allocation_id = aws_eip.nat[count.index].id
  subnet_id     = aws_subnet.public[count.index].id

  depends_on = [aws_internet_gateway.igw]

  tags = {
    Name = "${local.name_prefix}-nat-${count.index}"
  }
}

resource "aws_route_table" "public" {
  count  = var.enable_vpc_network ? 1 : 0
  vpc_id = aws_vpc.main[0].id

  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.igw[0].id
  }

  tags = {
    Name = "${local.name_prefix}-public-rt"
  }
}

resource "aws_route_table_association" "public" {
  count          = var.enable_vpc_network ? 2 : 0
  subnet_id      = aws_subnet.public[count.index].id
  route_table_id = aws_route_table.public[0].id
}

resource "aws_route_table" "private_app" {
  count  = local.nat_count
  vpc_id = aws_vpc.main[0].id

  route {
    cidr_block     = "0.0.0.0/0"
    nat_gateway_id = aws_nat_gateway.nat[var.single_nat_gateway ? 0 : count.index].id
  }

  tags = {
    Name = "${local.name_prefix}-private-app-rt-${count.index}"
  }
}

resource "aws_route_table_association" "private_app" {
  count          = local.use_nat ? 2 : 0
  subnet_id      = aws_subnet.private_app[count.index].id
  route_table_id = aws_route_table.private_app[var.single_nat_gateway ? 0 : count.index].id
}

resource "aws_route_table" "private_db" {
  count  = var.enable_vpc_network ? 1 : 0
  vpc_id = aws_vpc.main[0].id

  tags = {
    Name = "${local.name_prefix}-private-db-rt"
  }
}

resource "aws_route_table_association" "private_db" {
  count          = var.enable_vpc_network ? 2 : 0
  subnet_id      = aws_subnet.private_db[count.index].id
  route_table_id = aws_route_table.private_db[0].id
}

# Security Groups (Strict Tier Isolation: Internet -> ALB -> ECS -> RDS)
resource "aws_security_group" "alb" {
  count       = var.enable_vpc_network ? 1 : 0
  name        = "${local.name_prefix}-alb-sg"
  description = "Allow public HTTPS/HTTP into the CareConnect Application Load Balancer"
  vpc_id      = aws_vpc.main[0].id

  ingress {
    description = "HTTPS from Internet"
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  ingress {
    description = "HTTP redirect to HTTPS"
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  egress {
    description = "Outbound to ECS target group"
    from_port   = var.container_port
    to_port     = var.container_port
    protocol    = "tcp"
    cidr_blocks = [var.vpc_cidr]
  }
}

resource "aws_security_group" "ecs" {
  count       = var.enable_vpc_network ? 1 : 0
  name        = "${local.name_prefix}-ecs-sg"
  description = "Allow ALB traffic strictly to ECS Fargate tasks and outbound HTTPS/PostgreSQL"
  vpc_id      = aws_vpc.main[0].id

  ingress {
    description     = "App port strictly from ALB"
    from_port       = var.container_port
    to_port         = var.container_port
    protocol        = "tcp"
    security_groups = [aws_security_group.alb[0].id]
  }

  egress {
    description = "Outbound HTTPS (Secrets Manager, ECR, SNS, Gemini API) and PostgreSQL"
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

resource "aws_security_group" "rds" {
  count       = var.enable_vpc_network ? 1 : 0
  name        = "${local.name_prefix}-rds-sg"
  description = "Allow PostgreSQL strictly from ECS Fargate tasks"
  vpc_id      = aws_vpc.main[0].id

  ingress {
    description     = "PostgreSQL 5432 strictly from ECS tasks"
    from_port       = 5432
    to_port         = 5432
    protocol        = "tcp"
    security_groups = [aws_security_group.ecs[0].id]
  }
}
