'use client';

import { useEffect, useState } from 'react';
import { useSearch } from '@/hooks/useSearch';
import { useInstall } from '@/hooks/useInstall';
import { useServiceWorker } from '@/hooks/useServiceWorker';
import { useShareTarget } from '@/hooks/useShareTarget';
import { useFeedback } from '@/hooks/useFeedback';
import { useSessionPing } from '@/hooks/useSessionPing';
import { useActivePing } from '@/hooks/useActivePing';
import { useSavedProducts } from '@/hooks/useSavedProducts';
import { useLocale } from '@/lib/LocaleContext';
import { hasAutoPrompted, markAutoPrompted } from '@/lib/feedbackPrompt';
import Header from '@/components/Header';
import CaptureView from '@/components/CaptureView';
import ResultsView from '@/components/ResultsView';
import SavedView from '@/components/SavedView';
import InstallSheet from '@/components/InstallSheet';
import FeedbackButton from '@/components/FeedbackButton';
import FeedbackSheet from '@/components/FeedbackSheet';
import Toast from '@/components/Toast';

const AUTO_PROMPT_AFTER_SEARCHES = 2;
const AUTO_PROMPT_DELAY_MS = 1500;

export default function HomePage() {
  const {
    previewUrl,
    scanning,
    status,
    isError,
    results,
    gender,
    setGender,
    handleFile,
    resetSearch,
    searchCount,
  } = useSearch();

  const { showButton, isSheetOpen, platform, promptInstall, closeSheet, toastMessage, setToastMessage } = useInstall();

  const { hasUpdate, applyUpdate } = useServiceWorker(setToastMessage);

  useShareTarget(handleFile);

  useSessionPing();
  useActivePing();

  // قايمة "المحفوظات" مركزية هنا (مش جوه ResultsView) عشان الهيدر
  // يقدر يعرض عدّاد العناصر المحفوظة بغض النظر عن الشاشة الظاهرة
  // دلوقتي، وعشان تفضل موجودة حتى لو المستخدم رجع لشاشة الكاميرا.
  const { savedItems, isSaved, toggleSave, removeItems } = useSavedProducts();
  const [showSaved, setShowSaved] = useState(false);

  const { locale } = useLocale();
  const feedback = useFeedback(locale, results === null ? 'capture' : 'results');

  // بعد ثاني عملية بحث ناجحة، وطالما لسه ما ظهرش طلب فيدباك تلقائي
  // قبل كده على الجهاز ده، نفتح الشيت لوحده مرة واحدة بس (مش هيتكرر
  // تاني حتى لو المستخدم قفله من غير ما يبعت تقييم). بيظهر بلغة
  // الواجهة الحالية تلقائيًا لأن FeedbackSheet بياخد نصوصه من useLocale().
  useEffect(() => {
    if (searchCount < AUTO_PROMPT_AFTER_SEARCHES) return;
    if (hasAutoPrompted()) return;

    markAutoPrompted();
    const timer = setTimeout(() => feedback.open(), AUTO_PROMPT_DELAY_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchCount]);

  const handleToastClick = () => {
    if (hasUpdate) {
      applyUpdate();
    }
  };

  return (
    <>
      <Header
        showInstallBtn={showButton}
        onInstallClick={promptInstall}
        savedCount={savedItems.length}
        onSavedClick={() => setShowSaved(true)}
      />

      {showSaved ? (
        <SavedView items={savedItems} onToggleSave={toggleSave} onRemoveItems={removeItems} onBack={() => setShowSaved(false)} />
      ) : results === null ? (
        <CaptureView
          previewUrl={previewUrl}
          scanning={scanning}
          status={status}
          isError={isError}
          gender={gender}
          onGenderChange={setGender}
          onFileSelected={(file, source) => handleFile(file, undefined, source)}
        />
      ) : (
        <ResultsView
          results={results}
          gender={gender}
          onGenderChange={setGender}
          onBack={resetSearch}
          isSaved={isSaved}
          onToggleSave={toggleSave}
        />
      )}

      <InstallSheet
        isOpen={isSheetOpen}
        platform={platform}
        onClose={closeSheet}
      />

      <FeedbackButton onClick={feedback.open} />

      <FeedbackSheet
        isOpen={feedback.isOpen}
        rating={feedback.rating}
        comment={feedback.comment}
        status={feedback.status}
        onRatingChange={feedback.setRating}
        onCommentChange={feedback.setComment}
        onSubmit={feedback.submit}
        onClose={feedback.close}
      />

      <Toast
        message={toastMessage}
        onClick={hasUpdate ? handleToastClick : undefined}
      />
    </>
  );
}