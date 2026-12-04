import React, { useState } from 'react';
import { Heart, Image as ImageIcon } from 'lucide-react';
import { FamilyPost, SupportedLanguage } from '../../types';
import { getTranslation } from '../../utils/translations';
import { formatLocalDateNice } from '../../utils/dateUtils';
import { speakText } from '../../utils/speechUtils';
import { resolveFamilyImageUrl } from '../../assets/familyAssets';

interface FamilyFeedSectionProps {
  seniorId: string;
  posts: FamilyPost[];
  onPostAdded: () => void;
  language: SupportedLanguage;
  highContrast: boolean;
}

export const FamilyFeedSection: React.FC<FamilyFeedSectionProps> = ({
  posts,
  language,
  highContrast,
}) => {
  const t = getTranslation(language);
  const [reactedIds, setReactedIds] = useState<Set<string>>(new Set());
  const [failedImages, setFailedImages] = useState<Set<string>>(new Set());

  const handleReact = (postId: string, authorName: string) => {
    setReactedIds((prev) => new Set(prev).add(postId));

    const spoken = language === 'te'
      ? `${authorName} గారికి మీ ఆశీస్సులు మరియు ప్రేమ పంపబడ్డాయి!`
      : language === 'hi'
      ? `${authorName} को आपका आशीर्वाद और प्यार भेज दिया गया है!`
      : `Sent love and blessings to ${authorName}!`;
    speakText(spoken, language);
  };

  return (
    <section className={`rounded-3xl p-6 sm:p-8 transition-colors ${
      highContrast 
        ? 'bg-black border-2 border-yellow-400 text-yellow-300' 
        : 'bg-white border border-slate-200'
    }`}>
      <div className="flex items-center gap-3 mb-6">
        <div className="w-11 h-11 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center">
          <Heart className="w-6 h-6 fill-current" />
        </div>
        <div>
          <h2 className={`text-2xl font-bold ${highContrast ? 'text-yellow-300' : 'text-slate-900'}`}>
            {t.familyTitle}
          </h2>
          <p className={`text-xs font-medium ${highContrast ? 'text-yellow-200' : 'text-slate-500'}`}>
            Photos and messages from your children and grandchildren
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {posts.length === 0 ? (
          <div className="col-span-2 text-center py-10 text-slate-400">
            {t.noFamilyPosts}
          </div>
        ) : (
          posts.map((post) => {
            const hasReacted = reactedIds.has(post.id);
            const resolvedImg = resolveFamilyImageUrl(post.imageUrl);
            const showImage = Boolean(resolvedImg && !failedImages.has(post.id));

            return (
              <article
                key={post.id}
                className="rounded-2xl border border-slate-200 overflow-hidden bg-slate-50/40 flex flex-col"
              >
                {resolvedImg && (
                  <div className="relative h-56 bg-slate-100 overflow-hidden">
                    {showImage ? (
                      <>
                        <img
                          src={resolvedImg}
                          alt={`Shared by ${post.authorName}`}
                          referrerPolicy="no-referrer"
                          onError={() => setFailedImages((prev) => new Set(prev).add(post.id))}
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/75 via-black/30 to-transparent flex items-end p-4">
                          <p className="text-white text-xs font-semibold">
                            {post.authorName} · {post.authorRole}
                          </p>
                        </div>
                      </>
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-rose-50 to-amber-50 flex flex-col items-center justify-center p-4 text-slate-500">
                        <ImageIcon className="w-8 h-8 text-rose-400 mb-2" />
                        <p className="text-xs font-semibold text-slate-700">{post.authorName} · {post.authorRole}</p>
                      </div>
                    )}
                  </div>
                )}

                <div className="p-5 flex-1 flex flex-col justify-between">
                  <div>
                    {!resolvedImg && (
                      <div className="flex items-center gap-2 mb-2 text-xs font-semibold text-emerald-800">
                        <span>{post.authorName}</span>
                        <span aria-hidden="true">·</span>
                        <span>{post.authorRole}</span>
                      </div>
                    )}
                    <p className="text-slate-800 text-sm sm:text-base leading-relaxed font-medium">
                      {post.message}
                    </p>
                  </div>

                  <div className="mt-4 pt-4 border-t border-slate-200 flex items-center justify-between">
                    <span className="text-xs text-slate-500 font-medium tabular-nums">
                      {formatLocalDateNice(post.createdAt, language)}
                    </span>
                    <button
                      onClick={() => handleReact(post.id, post.authorName)}
                      className={`min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-1.5 transition-colors active:scale-95 whitespace-nowrap ${
                        hasReacted
                          ? 'bg-rose-600 text-white'
                          : 'bg-rose-100 hover:bg-rose-200 text-rose-800'
                      }`}
                    >
                      <Heart className={`w-4 h-4 ${hasReacted ? 'fill-current' : ''}`} />
                      <span>{hasReacted ? 'Blessings Sent' : t.sendLove}</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })
        )}
      </div>
    </section>
  );
};
