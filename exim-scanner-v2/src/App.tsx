import { useEffect, useRef, useState } from 'react';
import { FileSpreadsheet, LogOut, ScanLine } from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  AppScreen,
  BatchSaveSummary,
  BatchScanItem,
  CapturedPhoto,
  DocumentData,
  DuplicateMatch,
  RecentScanItem,
  ScanMode,
  SheetConfig,
  VisitingCardData,
} from './types/scanner';
import {
  clearAccessToken,
  getAccessToken,
  googleSignIn,
  initAuth,
  logout,
} from './utils/auth';
import {
  CARDS_TAB_NAME,
  DOCUMENTS_TAB_NAME,
  formatCardRow,
  formatDocumentRow,
  formatDocumentTypeLabel,
  formatScanTimestamp,
} from './utils/normalizers';
import {
  loadRecentScans,
  loadSheetConfig,
  prependRecentScan,
  prependRecentScans,
  saveSheetConfig,
} from './utils/storage';
import {
  appendRowsToSheet,
  appendRowToSheet,
  AuthExpiredError,
  checkBatchCardDuplicates,
  checkCardDuplicate,
  connectExistingSpreadsheet,
  createScannerSpreadsheet,
  uploadPhotosToDrive,
} from './utils/workspace';
import { extractScan, MAX_FILES_PER_SCAN, type ExtractResult } from './utils/api';
import { HomeScreen } from './components/HomeScreen';
import { CaptureScreen } from './components/CaptureScreen';
import { ReadingScreen } from './components/ReadingScreen';
import { ErrorScreen } from './components/ErrorScreen';
import { ReviewScreen } from './components/ReviewScreen';
import { SavedScreen } from './components/SavedScreen';
import { SheetSetupModal } from './components/SheetSetupModal';
import { BatchCaptureScreen, MAX_BATCH_FILES } from './components/BatchCaptureScreen';

/** How many batch files are read at the same time. */
const BATCH_CONCURRENCY = 3;
import { BatchReviewScreen } from './components/BatchReviewScreen';
import { BatchSavedScreen } from './components/BatchSavedScreen';

export default function App() {
  // Navigation & scan session state
  const [screen, setScreen] = useState<AppScreen>('home');
  const [scanMode, setScanMode] = useState<ScanMode>('card');
  const [photos, setPhotos] = useState<CapturedPhoto[]>([]);
  const [cardData, setCardData] = useState<VisitingCardData | null>(null);
  const [documentData, setDocumentData] = useState<DocumentData | null>(null);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [lastSavedItem, setLastSavedItem] = useState<RecentScanItem | null>(null);

  // Auth & Workspace state
  const [user, setUser] = useState<User | null>(null);
  const [hasAccessToken, setHasAccessToken] = useState<boolean>(false);
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Sheet setup & recent history
  const [sheetConfig, setSheetConfig] = useState<SheetConfig | null>(() => loadSheetConfig());
  const [recentScans, setRecentScans] = useState<RecentScanItem[]>(() => loadRecentScans());
  const [isSheetModalOpen, setIsSheetModalOpen] = useState<boolean>(false);
  const [isSheetBusy, setIsSheetBusy] = useState<boolean>(false);
  const [sheetError, setSheetError] = useState<string | null>(null);

  // Save flow state (single scan)
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [saveStatusText, setSaveStatusText] = useState<string>('');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [duplicateMatch, setDuplicateMatch] = useState<DuplicateMatch | null>(null);
  const [showConfirmSave, setShowConfirmSave] = useState<boolean>(false);

  // Batch multi-file scan state
  const [batchMode, setBatchMode] = useState<ScanMode>('document');
  const [batchFiles, setBatchFiles] = useState<CapturedPhoto[]>([]);
  const [batchItems, setBatchItems] = useState<BatchScanItem[]>([]);
  const [isReadingBatch, setIsReadingBatch] = useState<boolean>(false);
  const [showBatchConfirmSave, setShowBatchConfirmSave] = useState<boolean>(false);
  const [showBatchDuplicateDialog, setShowBatchDuplicateDialog] = useState<boolean>(false);
  const [batchSaveSummary, setBatchSaveSummary] = useState<BatchSaveSummary | null>(null);
  const batchAbortRef = useRef<AbortController | null>(null);
  // Remembers the Drive link of the current single scan, so a failed Sheets write
  // followed by "Save" again does not upload the same photos twice.
  const singleUploadRef = useRef<{ key: string; link: string } | null>(null);

  useEffect(() => {
    const unsubscribe = initAuth(
      (signedInUser, _token) => {
        setUser(signedInUser);
        setHasAccessToken(true);
        setAuthError(null);
      },
      (maybeUser) => {
        setUser(maybeUser);
        setHasAccessToken(false);
      }
    );
    return () => unsubscribe();
  }, []);

  // Warn before accidentally closing/reloading the browser tab while reviewing unsaved extracted scans
  useEffect(() => {
    const hasUnsavedReview =
      screen === 'review' ||
      (screen === 'batch_review' &&
        batchItems.some((it) => it.status !== 'saved' && it.status !== 'error'));
    if (!hasUnsavedReview) return;

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [screen, batchItems]);

  const handleSignIn = async () => {
    setIsSigningIn(true);
    setAuthError(null);
    setSaveError(null);
    try {
      const result = await googleSignIn();
      setUser(result.user);
      setHasAccessToken(true);
      // Prompt first-time users to pick or create their Google Sheet right after signing in
      if (!sheetConfig) {
        setIsSheetModalOpen(true);
      }
    } catch (err: unknown) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Google sign-in was cancelled or blocked. Please allow popups and try again.';
      setAuthError(message);
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await logout();
    setUser(null);
    setHasAccessToken(false);
  };

  const handleCreateNewSheet = async () => {
    const token = getAccessToken();
    if (!token) {
      setHasAccessToken(false);
      setIsSheetModalOpen(false);
      return;
    }
    setIsSheetBusy(true);
    setSheetError(null);
    try {
      const config = await createScannerSpreadsheet(token);
      saveSheetConfig(config);
      setSheetConfig(config);
      setIsSheetModalOpen(false);
    } catch (err: unknown) {
      if (err instanceof AuthExpiredError) {
        clearAccessToken();
        setHasAccessToken(false);
        setIsSheetModalOpen(false);
        setAuthError(err.message);
      } else {
        setSheetError(err instanceof Error ? err.message : 'Could not create the Google Sheet.');
      }
    } finally {
      setIsSheetBusy(false);
    }
  };

  const handleConnectSheetUrl = async (sheetId: string) => {
    const token = getAccessToken();
    if (!token) {
      setHasAccessToken(false);
      setIsSheetModalOpen(false);
      return;
    }
    setIsSheetBusy(true);
    setSheetError(null);
    try {
      const config = await connectExistingSpreadsheet(token, sheetId);
      saveSheetConfig(config);
      setSheetConfig(config);
      setIsSheetModalOpen(false);
    } catch (err: unknown) {
      if (err instanceof AuthExpiredError) {
        clearAccessToken();
        setHasAccessToken(false);
        setIsSheetModalOpen(false);
        setAuthError(err.message);
      } else {
        setSheetError(
          err instanceof Error ? err.message : 'Could not connect to that Google Sheet.'
        );
      }
    } finally {
      setIsSheetBusy(false);
    }
  };

  const handleStartScan = (mode: ScanMode) => {
    setScanMode(mode);
    setPhotos([]);
    setCardData(null);
    setDocumentData(null);
    setErrorMessage('');
    setSaveError(null);
    setDuplicateMatch(null);
    setShowConfirmSave(false);
    setScreen('capture');
  };

  const handleAddPhotos = (newPhotos: CapturedPhoto[]) => {
    setPhotos((prev) => [...prev, ...newPhotos].slice(0, MAX_FILES_PER_SCAN[scanMode]));
  };

  const handleRemovePhoto = (id: string) => {
    setPhotos((prev) => prev.filter((p) => p.id !== id));
  };

  /** Marks the Google session as expired so the Sign in button shows again. */
  const handleAuthExpired = (message: string) => {
    clearAccessToken();
    setHasAccessToken(false);
    setAuthError(message);
  };

  /**
   * Returns a valid access token, opening the Google sign-in popup if needed.
   * Must be the first await inside a click handler, or the browser may block the popup.
   */
  const ensureAccessToken = async (): Promise<string | null> => {
    const existing = getAccessToken();
    if (existing) return existing;
    setIsSigningIn(true);
    setAuthError(null);
    try {
      const result = await googleSignIn();
      setUser(result.user);
      setHasAccessToken(true);
      return result.accessToken;
    } catch (err: unknown) {
      setAuthError(
        err instanceof Error && err.message
          ? err.message
          : 'Google sign-in was cancelled or blocked. Please allow popups and try again.'
      );
      return null;
    } finally {
      setIsSigningIn(false);
    }
  };

  const runExtraction = async () => {
    if (photos.length === 0) return;

    const token = await ensureAccessToken();
    if (!token) {
      setErrorMessage('Please sign in with Google first. The scanner only works for signed-in staff.');
      setScreen('error');
      return;
    }

    setScreen('reading');
    setErrorMessage('');
    setSaveError(null);

    const result = await extractScan(scanMode, photos, token);
    if (!result.ok) {
      if (result.authExpired) handleAuthExpired(result.error ?? '');
      setErrorMessage(result.error ?? 'Could not read this scan. Please try again.');
      setScreen('error');
      return;
    }

    if (scanMode === 'card') {
      setCardData(result.data as VisitingCardData);
      setDocumentData(null);
    } else {
      setDocumentData(result.data as DocumentData);
      setCardData(null);
    }
    setScreen('review');
  };

  /**
   * Step 1 of saving: for cards, run duplicate check first. If duplicate found, ask Save anyway / Skip.
   * Otherwise open the explicit Save Confirmation modal before mutating Drive & Sheets.
   */
  const handleRequestSave = async () => {
    const token = getAccessToken();
    if (!token) {
      setHasAccessToken(false);
      setSaveError('Please sign in with Google to save this scan.');
      return;
    }
    if (!sheetConfig) {
      setIsSheetModalOpen(true);
      return;
    }

    setSaveError(null);
    setDuplicateMatch(null);

    if (scanMode === 'card' && cardData) {
      setIsSaving(true);
      setSaveStatusText('Checking for duplicates...');
      try {
        const match = await checkCardDuplicate(token, sheetConfig.sheetId, cardData);
        setIsSaving(false);
        setSaveStatusText('');
        if (match) {
          setDuplicateMatch(match);
          return;
        }
        setShowConfirmSave(true);
      } catch (err: unknown) {
        setIsSaving(false);
        setSaveStatusText('');
        if (err instanceof AuthExpiredError) {
          clearAccessToken();
          setHasAccessToken(false);
          setSaveError(err.message);
        } else {
          setSaveError(
            err instanceof Error
              ? err.message
              : 'Could not check your Google Sheet. Please try again.'
          );
        }
      }
    } else {
      setShowConfirmSave(true);
    }
  };

  /**
   * Step 2 of saving (after explicit user confirmation or "Save anyway"):
   * Uploads photos to Drive folder "Exim Scanner Photos" and appends the row to Google Sheets.
   */
  const executeSaveToWorkspace = async () => {
    const token = getAccessToken();
    if (!token || !sheetConfig) {
      setHasAccessToken(false);
      setShowConfirmSave(false);
      setDuplicateMatch(null);
      return;
    }

    setIsSaving(true);
    setSaveError(null);

    try {
      const nowIso = new Date().toISOString();
      const scannedAtCell = formatScanTimestamp(nowIso);
      const scannedBy = user?.email || 'Unknown user';

      const prefix =
        scanMode === 'card'
          ? cardData?.name || cardData?.company || 'card'
          : documentData?.document_number || documentData?.document_type || 'document';

      const uploadKey = photos.map((p) => p.id).join('|');
      let photoLink: string;
      if (singleUploadRef.current?.key === uploadKey) {
        photoLink = singleUploadRef.current.link;
      } else {
        setSaveStatusText('Uploading photos to Drive...');
        photoLink = await uploadPhotosToDrive(token, photos, prefix);
        singleUploadRef.current = { key: uploadKey, link: photoLink };
      }

      setSaveStatusText('Saving row to Google Sheet...');
      let title = '';
      let subtitle = '';

      if (scanMode === 'card' && cardData) {
        const row = formatCardRow(cardData, scannedAtCell, scannedBy, photoLink);
        await appendRowToSheet(token, sheetConfig.sheetId, CARDS_TAB_NAME, row);
        title = cardData.name || cardData.company || 'Visiting Card';
        subtitle = cardData.company || cardData.mobile_numbers[0] || 'Visiting Card';
      } else if (scanMode === 'document' && documentData) {
        const row = formatDocumentRow(documentData, scannedAtCell, scannedBy, photoLink);
        await appendRowToSheet(token, sheetConfig.sheetId, DOCUMENTS_TAB_NAME, row);
        const typeLabel = formatDocumentTypeLabel(documentData.document_type);
        title = documentData.document_number
          ? `${typeLabel} · ${documentData.document_number}`
          : typeLabel;
        subtitle = documentData.from_party || documentData.to_party || typeLabel;
      }

      const savedItem: RecentScanItem = {
        id: `scan_${Date.now()}`,
        mode: scanMode,
        title,
        subtitle,
        savedAt: nowIso,
        sheetUrl: sheetConfig.sheetUrl,
        photoLink,
      };

      const updatedRecent = prependRecentScan(savedItem);
      setRecentScans(updatedRecent);
      setLastSavedItem(savedItem);
      setShowConfirmSave(false);
      setDuplicateMatch(null);
      setScreen('saved');
    } catch (err: unknown) {
      setShowConfirmSave(false);
      setDuplicateMatch(null);
      if (err instanceof AuthExpiredError) {
        clearAccessToken();
        setHasAccessToken(false);
        setSaveError(err.message);
      } else {
        setSaveError(
          err instanceof Error
            ? err.message
            : 'Could not save to Google Sheets. Please try again.'
        );
      }
    } finally {
      setIsSaving(false);
      setSaveStatusText('');
    }
  };

  // ---- Batch multi-file scanning handlers ----

  const handleStartBatchScan = () => {
    setBatchFiles([]);
    setBatchItems([]);
    setSaveError(null);
    setShowBatchConfirmSave(false);
    setShowBatchDuplicateDialog(false);
    setBatchSaveSummary(null);
    setScreen('batch_capture');
  };

  /** Applies one extraction result to its batch item. */
  const applyBatchResult = (id: string, mode: ScanMode, result: ExtractResult) => {
    setBatchItems((prev) =>
      prev.map((it) => {
        if (it.id !== id) return it;
        if (!result.ok) {
          return {
            ...it,
            status: 'error',
            selected: false,
            error: result.error ?? 'Could not read this file.',
          };
        }
        return {
          ...it,
          status: 'ready',
          selected: true,
          error: null,
          cardData: mode === 'card' ? (result.data as VisitingCardData) : null,
          documentData: mode === 'document' ? (result.data as DocumentData) : null,
        };
      })
    );
  };

  /** Short buzz + tab title so staff notice the batch finished even if they switched tabs. */
  const notifyBatchFinished = (readyCount: number, failedCount: number) => {
    try {
      navigator.vibrate?.(failedCount > 0 ? [80, 60, 80] : 120);
    } catch {
      // vibration not supported (desktop / iPhone): ignore
    }
    const originalTitle = document.title.replace(/^\(.*?\)\s*/, '');
    document.title = `(${readyCount} ready${failedCount ? `, ${failedCount} failed` : ''}) ${originalTitle}`;
    window.setTimeout(() => {
      document.title = originalTitle;
    }, 8000);
  };

  const handleStartBatchReading = async () => {
    if (batchFiles.length === 0) return;

    const token = await ensureAccessToken();
    if (!token) return;

    const mode = batchMode;
    const initialItems: BatchScanItem[] = batchFiles.map((file) => ({
      id: file.id,
      file,
      status: 'queued',
      selected: false,
      cardData: null,
      documentData: null,
      error: null,
      duplicateMatch: null,
    }));

    setBatchItems(initialItems);
    setSaveError(null);
    setShowBatchConfirmSave(false);
    setShowBatchDuplicateDialog(false);
    setIsReadingBatch(true);
    setScreen('batch_review');

    const controller = new AbortController();
    batchAbortRef.current = controller;

    // A few files at a time: fast, but gentle on the Gemini rate limit.
    const queue = [...initialItems];
    const concurrency = Math.min(BATCH_CONCURRENCY, queue.length);
    let readyCount = 0;
    let failedCount = 0;

    const worker = async () => {
      while (queue.length > 0 && !controller.signal.aborted) {
        const nextItem = queue.shift();
        if (!nextItem) break;

        setBatchItems((prev) =>
          prev.map((it) => (it.id === nextItem.id ? { ...it, status: 'reading', error: null } : it))
        );

        // No abort signal here on purpose: a file already sent is already paid for, so let it finish.
        const result = await extractScan(mode, [nextItem.file], token);
        if (!result.ok && result.authExpired) {
          // No point sending the rest: every call would fail the same way.
          handleAuthExpired(result.error ?? '');
          controller.abort();
        }
        if (result.ok) readyCount += 1;
        else failedCount += 1;
        applyBatchResult(nextItem.id, mode, result);
      }
    };

    await Promise.all(Array.from({ length: concurrency }, () => worker()));

    if (controller.signal.aborted) {
      // Files that never started stay retryable.
      const notStarted = new Set(queue.map((it) => it.id));
      setBatchItems((prev) =>
        prev.map((it) =>
          notStarted.has(it.id) || it.status === 'queued' || it.status === 'reading'
            ? { ...it, status: 'error', selected: false, error: 'Not read — reading was stopped. Tap Try again.' }
            : it
        )
      );
    }

    batchAbortRef.current = null;
    setIsReadingBatch(false);
    notifyBatchFinished(readyCount, failedCount);
  };

  const handleCancelBatchReading = () => {
    batchAbortRef.current?.abort();
  };

  const handleRetryBatchItem = async (id: string) => {
    const target = batchItems.find((it) => it.id === id);
    if (!target) return;

    const token = await ensureAccessToken();
    if (!token) return;

    setBatchItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, status: 'reading', error: null } : it))
    );

    const result = await extractScan(batchMode, [target.file], token);
    if (!result.ok && result.authExpired) handleAuthExpired(result.error ?? '');
    applyBatchResult(id, batchMode, result);
  };

  const handleRetryAllFailedBatchItems = async () => {
    const failed = batchItems.filter((it) => it.status === 'error');
    if (failed.length === 0) return;

    const token = await ensureAccessToken();
    if (!token) return;

    setIsReadingBatch(true);
    const controller = new AbortController();
    batchAbortRef.current = controller;
    for (const item of failed) {
      if (controller.signal.aborted) break;
      setBatchItems((prev) =>
        prev.map((it) => (it.id === item.id ? { ...it, status: 'reading', error: null } : it))
      );
      const result = await extractScan(batchMode, [item.file], token);
      if (!result.ok && result.authExpired) {
        handleAuthExpired(result.error ?? '');
        controller.abort();
      }
      applyBatchResult(item.id, batchMode, result);
    }
    batchAbortRef.current = null;
    setIsReadingBatch(false);
  };

  const handleRequestBatchSave = async () => {
    const token = getAccessToken();
    if (!token) {
      setHasAccessToken(false);
      setSaveError('Please sign in with Google to save your batch.');
      return;
    }
    if (!sheetConfig) {
      setIsSheetModalOpen(true);
      return;
    }

    const selectedItems = batchItems.filter((it) => it.status === 'ready' && it.selected);
    if (selectedItems.length === 0) return;

    setSaveError(null);
    setShowBatchDuplicateDialog(false);

    if (batchMode === 'card') {
      setIsSaving(true);
      setSaveStatusText('Checking cards for duplicates...');
      try {
        const candidates = selectedItems
          .filter((it) => it.cardData !== null)
          .map((it) => ({ id: it.id, card: it.cardData! }));
        const duplicateMap = await checkBatchCardDuplicates(token, sheetConfig.sheetId, candidates);

        setBatchItems((prev) =>
          prev.map((it) => ({
            ...it,
            duplicateMatch: duplicateMap.get(it.id) ?? null,
          }))
        );

        setIsSaving(false);
        setSaveStatusText('');

        if (duplicateMap.size > 0) {
          setShowBatchDuplicateDialog(true);
          return;
        }
        setShowBatchConfirmSave(true);
      } catch (err: unknown) {
        setIsSaving(false);
        setSaveStatusText('');
        if (err instanceof AuthExpiredError) {
          clearAccessToken();
          setHasAccessToken(false);
          setSaveError(err.message);
        } else {
          setSaveError(
            err instanceof Error
              ? err.message
              : 'Could not check your Google Sheet for duplicates. Please try again.'
          );
        }
      }
    } else {
      setShowBatchConfirmSave(true);
    }
  };

  /**
   * Saves the selected batch items. Each file is uploaded on its own, so one bad upload no longer
   * cancels the whole batch. Items are marked "saved" only after their rows are really in the Sheet,
   * and Drive links are remembered so a retry never uploads the same file twice.
   */
  const executeBatchSave = async (skipDuplicates: boolean) => {
    const token = getAccessToken();
    if (!token || !sheetConfig) {
      setHasAccessToken(false);
      setShowBatchConfirmSave(false);
      setShowBatchDuplicateDialog(false);
      return;
    }

    const selectedItems = batchItems.filter((it) => it.status === 'ready' && it.selected);
    const itemsToSave = skipDuplicates
      ? selectedItems.filter((it) => it.duplicateMatch === null)
      : selectedItems;
    const skippedCount = selectedItems.length - itemsToSave.length;

    setShowBatchDuplicateDialog(false);
    setShowBatchConfirmSave(false);
    if (itemsToSave.length === 0) return;

    setIsSaving(true);
    setSaveError(null);

    const scannedBy = user?.email || 'Unknown user';
    const tabName = batchMode === 'card' ? CARDS_TAB_NAME : DOCUMENTS_TAB_NAME;
    const prepared: Array<{ id: string; row: string[]; recent: RecentScanItem }> = [];
    const uploadFailures = new Map<string, string>();
    let authExpiredMessage: string | null = null;
    let appendErrorMessage: string | null = null;
    let appended = false;

    try {
      for (let i = 0; i < itemsToSave.length; i++) {
        const item = itemsToSave[i];
        setSaveStatusText(`Uploading file ${i + 1} of ${itemsToSave.length} to Drive...`);
        setBatchItems((prev) =>
          prev.map((it) => (it.id === item.id ? { ...it, status: 'saving', error: null } : it))
        );

        try {
          const prefix =
            batchMode === 'card'
              ? item.cardData?.name || item.cardData?.company || 'card'
              : item.documentData?.document_number || item.documentData?.document_type || 'document';

          const photoLink = item.photoLink || (await uploadPhotosToDrive(token, [item.file], prefix));
          if (!item.photoLink) {
            setBatchItems((prev) => prev.map((it) => (it.id === item.id ? { ...it, photoLink } : it)));
          }

          const nowIso = new Date().toISOString();
          const scannedAtCell = formatScanTimestamp(nowIso);

          if (batchMode === 'card' && item.cardData) {
            prepared.push({
              id: item.id,
              row: formatCardRow(item.cardData, scannedAtCell, scannedBy, photoLink),
              recent: {
                id: `scan_${Date.now()}_${i}`,
                mode: 'card',
                title: item.cardData.name || item.cardData.company || item.file.name,
                subtitle: item.cardData.company || item.cardData.mobile_numbers[0] || 'Visiting Card',
                savedAt: nowIso,
                sheetUrl: sheetConfig.sheetUrl,
                photoLink,
              },
            });
          } else if (batchMode === 'document' && item.documentData) {
            const typeLabel = formatDocumentTypeLabel(item.documentData.document_type);
            prepared.push({
              id: item.id,
              row: formatDocumentRow(item.documentData, scannedAtCell, scannedBy, photoLink),
              recent: {
                id: `scan_${Date.now()}_${i}`,
                mode: 'document',
                title: item.documentData.document_number
                  ? `${typeLabel} · ${item.documentData.document_number}`
                  : typeLabel,
                subtitle: item.documentData.from_party || item.documentData.to_party || typeLabel,
                savedAt: nowIso,
                sheetUrl: sheetConfig.sheetUrl,
                photoLink,
              },
            });
          }
        } catch (err: unknown) {
          if (err instanceof AuthExpiredError) {
            authExpiredMessage = err.message;
            break; // every further call would fail too
          }
          uploadFailures.set(
            item.id,
            `Not saved: ${err instanceof Error ? err.message : 'Drive upload failed.'}`
          );
        }
      }

      if (prepared.length > 0 && !authExpiredMessage) {
        setSaveStatusText(`Saving ${prepared.length} ${prepared.length === 1 ? 'row' : 'rows'} to Google Sheet...`);
        try {
          await appendRowsToSheet(token, sheetConfig.sheetId, tabName, prepared.map((p) => p.row));
          appended = true;
        } catch (err: unknown) {
          if (err instanceof AuthExpiredError) {
            authExpiredMessage = err.message;
          } else {
            appendErrorMessage = err instanceof Error ? err.message : 'Google Sheets did not accept the rows.';
          }
        }
      }
    } finally {
      const savedIds = new Set(appended ? prepared.map((p) => p.id) : []);
      setBatchItems((prev) =>
        prev.map((it) => {
          if (savedIds.has(it.id)) {
            return { ...it, status: 'saved', selected: false, error: null };
          }
          if (it.status === 'saving') {
            return { ...it, status: 'ready', error: uploadFailures.get(it.id) ?? null };
          }
          return it;
        })
      );
      setIsSaving(false);
      setSaveStatusText('');
    }

    if (appended) {
      const updatedRecent = prependRecentScans(prepared.map((p) => p.recent).reverse());
      setRecentScans(updatedRecent);
    }

    if (authExpiredMessage) {
      handleAuthExpired(authExpiredMessage);
      setSaveError(
        `${authExpiredMessage} Your reviewed rows are kept on this screen — sign in again and tap Save.`
      );
      return;
    }

    if (appendErrorMessage) {
      setSaveError(
        `Could not write the rows to Google Sheets (${appendErrorMessage}). Nothing is lost: tap Save again. Files already uploaded to Drive will not be uploaded twice.`
      );
      return;
    }

    if (uploadFailures.size > 0) {
      setSaveError(
        appended
          ? `${prepared.length} saved. ${uploadFailures.size} could not be uploaded to Drive and are still listed below — tap Save to retry them.`
          : 'None of the selected files could be uploaded to Drive. Check your connection and tap Save again.'
      );
      return;
    }

    setBatchSaveSummary({
      mode: batchMode,
      savedCount: prepared.length,
      skippedCount,
      failedCount: 0,
      sheetUrl: sheetConfig.sheetUrl,
      sheetTitle: sheetConfig.sheetTitle,
    });
    setScreen('batch_saved');
  };

  const handleResetToHome = () => {
    setPhotos([]);
    setCardData(null);
    setDocumentData(null);
    setErrorMessage('');
    setSaveError(null);
    setDuplicateMatch(null);
    setShowConfirmSave(false);
    setShowBatchConfirmSave(false);
    setShowBatchDuplicateDialog(false);
    setScreen('home');
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Compact Sticky Header (56px, well within 15% mobile sticky cap) */}
      <header className="sticky top-0 z-30 h-14 bg-navy-900 text-white border-b border-navy-950/20">
        <div className="max-w-5xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={handleResetToHome}
            className="inline-flex items-center gap-2.5 min-h-[44px] -ml-1 px-1 rounded-lg text-left focus-visible:outline-2 focus-visible:outline-white whitespace-nowrap shrink-0"
          >
            <ScanLine className="w-5 h-5 text-white shrink-0" aria-hidden="true" />
            <span className="font-display text-base sm:text-lg font-bold tracking-tight">
              Exim Scanner
            </span>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            {hasAccessToken && (
              <button
                type="button"
                onClick={() => {
                  setSheetError(null);
                  setIsSheetModalOpen(true);
                }}
                aria-label="Configure Google Sheet"
                className="min-h-[40px] px-3 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
                <span className="max-w-[120px] sm:max-w-[180px] truncate">
                  {sheetConfig ? sheetConfig.sheetTitle : 'Connect Sheet'}
                </span>
              </button>
            )}

            {user && (
              <button
                type="button"
                onClick={handleSignOut}
                aria-label={`Sign out ${user.email ?? ''}`}
                title={user.email ?? 'Sign out'}
                className="min-w-[40px] min-h-[40px] px-2.5 rounded-lg hover:bg-white/15 text-slate-200 hover:text-white inline-flex items-center gap-1.5 text-xs font-medium transition-colors shrink-0"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-5 sm:py-8">
        {screen === 'home' && (
          <HomeScreen
            userEmail={user?.email ?? null}
            hasAccessToken={hasAccessToken}
            isSigningIn={isSigningIn}
            authError={authError}
            sheetConfig={sheetConfig}
            recentScans={recentScans}
            onSignIn={handleSignIn}
            onOpenSheetSetup={() => {
              setSheetError(null);
              setIsSheetModalOpen(true);
            }}
            onStartScan={handleStartScan}
            onStartBatchScan={handleStartBatchScan}
          />
        )}

        {screen === 'capture' && (
          <CaptureScreen
            mode={scanMode}
            photos={photos}
            maxPhotos={MAX_FILES_PER_SCAN[scanMode]}
            onAddPhotos={handleAddPhotos}
            onRemovePhoto={handleRemovePhoto}
            onBack={handleResetToHome}
            onProceed={runExtraction}
          />
        )}

        {screen === 'reading' && <ReadingScreen mode={scanMode} photos={photos} />}

        {screen === 'error' && (
          <ErrorScreen
            mode={scanMode}
            message={errorMessage}
            onTryAgain={runExtraction}
            onRetakePhotos={() => setScreen('capture')}
            onGoHome={handleResetToHome}
          />
        )}

        {screen === 'review' && (
          <ReviewScreen
            mode={scanMode}
            photos={photos}
            cardData={cardData}
            documentData={documentData}
            hasAccessToken={hasAccessToken}
            isSigningIn={isSigningIn}
            sheetConfig={sheetConfig}
            isSaving={isSaving}
            saveStatusText={saveStatusText}
            saveError={saveError}
            duplicateMatch={duplicateMatch}
            showConfirmSave={showConfirmSave}
            onChangeCard={setCardData}
            onChangeDocument={setDocumentData}
            onBackToCapture={() => setScreen('capture')}
            onSignIn={handleSignIn}
            onOpenSheetSetup={() => {
              setSheetError(null);
              setIsSheetModalOpen(true);
            }}
            onRequestSave={handleRequestSave}
            onConfirmSave={executeSaveToWorkspace}
            onCancelConfirmSave={() => setShowConfirmSave(false)}
            onSaveDuplicateAnyway={executeSaveToWorkspace}
            onSkipDuplicate={handleResetToHome}
          />
        )}

        {screen === 'saved' && lastSavedItem && (
          <SavedScreen
            savedItem={lastSavedItem}
            sheetTitle={sheetConfig?.sheetTitle || 'Exim Scanner Data'}
            onScanAnother={handleResetToHome}
          />
        )}

        {screen === 'batch_capture' && (
          <BatchCaptureScreen
            mode={batchMode}
            files={batchFiles}
            onChangeMode={setBatchMode}
            onAddFiles={(newFiles) =>
              setBatchFiles((prev) => [...prev, ...newFiles].slice(0, MAX_BATCH_FILES))
            }
            onRemoveFile={(id) => setBatchFiles((prev) => prev.filter((f) => f.id !== id))}
            onClearAll={() => setBatchFiles([])}
            onBack={handleResetToHome}
            onStartReading={handleStartBatchReading}
          />
        )}

        {screen === 'batch_review' && (
          <BatchReviewScreen
            mode={batchMode}
            items={batchItems}
            isReadingBatch={isReadingBatch}
            hasAccessToken={hasAccessToken}
            isSigningIn={isSigningIn}
            sheetConfig={sheetConfig}
            isSaving={isSaving}
            saveStatusText={saveStatusText}
            saveError={saveError}
            showConfirmSave={showBatchConfirmSave}
            showDuplicateDialog={showBatchDuplicateDialog}
            onToggleSelect={(id) =>
              setBatchItems((prev) =>
                prev.map((it) => (it.id === id ? { ...it, selected: !it.selected } : it))
              )
            }
            onSelectAllReady={(selected) =>
              setBatchItems((prev) =>
                prev.map((it) => (it.status === 'ready' ? { ...it, selected } : it))
              )
            }
            onUpdateCard={(id, updated) =>
              setBatchItems((prev) =>
                prev.map((it) => (it.id === id ? { ...it, cardData: updated } : it))
              )
            }
            onUpdateDocument={(id, updated) =>
              setBatchItems((prev) =>
                prev.map((it) => (it.id === id ? { ...it, documentData: updated } : it))
              )
            }
            onRetryItem={handleRetryBatchItem}
            onRetryAllFailed={handleRetryAllFailedBatchItems}
            onCancelReading={handleCancelBatchReading}
            onRemoveItem={(id) => {
              setBatchItems((prev) => prev.filter((it) => it.id !== id));
              setBatchFiles((prev) => prev.filter((f) => f.id !== id));
            }}
            onBackToQueue={() => setScreen('batch_capture')}
            onSignIn={handleSignIn}
            onOpenSheetSetup={() => {
              setSheetError(null);
              setIsSheetModalOpen(true);
            }}
            onRequestSave={handleRequestBatchSave}
            onConfirmSave={() => executeBatchSave(false)}
            onCancelConfirmSave={() => setShowBatchConfirmSave(false)}
            onSaveSkippingDuplicates={() => executeBatchSave(true)}
            onSaveAllIncludingDuplicates={() => executeBatchSave(false)}
            onCloseDuplicateDialog={() => setShowBatchDuplicateDialog(false)}
          />
        )}

        {screen === 'batch_saved' && batchSaveSummary && (
          <BatchSavedScreen
            summary={batchSaveSummary}
            onScanAnother={handleResetToHome}
            onStartAnotherBatch={handleStartBatchScan}
          />
        )}
      </main>

      {/* Google Sheet Setup Modal */}
      <SheetSetupModal
        isOpen={isSheetModalOpen}
        currentConfig={sheetConfig}
        isBusy={isSheetBusy}
        errorMessage={sheetError}
        onClose={() => setIsSheetModalOpen(false)}
        onCreateNewSheet={handleCreateNewSheet}
        onConnectUrl={handleConnectSheetUrl}
      />
    </div>
  );
}
