export function getLocalISTDateString(d: Date = new Date()): string {
  const offsetMinutes = 330; // IST is UTC+5:30
  const utc = d.getTime() + d.getTimezoneOffset() * 60000;
  const istDate = new Date(utc + 60000 * offsetMinutes);

  const year = istDate.getFullYear();
  const month = String(istDate.getMonth() + 1).padStart(2, '0');
  const day = String(istDate.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
