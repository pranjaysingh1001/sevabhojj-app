import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  Camera,
  CheckCircle2,
  Clock,
  ScanLine,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type { FoodCategory, QualityScreeningResult } from '../../database/schema';
import { api } from '../lib/api';

export interface FreshnessScanProps {
  foodTitle: string;
  foodCategory: FoodCategory;
  currentExpiryHours: string;
  previewUrl: string;
  screeningResult: QualityScreeningResult | null;
  manualHygieneConfirmed: boolean;
  resetKey?: number;
  onPreviewChange: (url: string) => void;
  onResultChange: (result: QualityScreeningResult | null) => void;
  onApplyShelfLife: (hours: number) => void;
  onManualHygieneChange: (confirmed: boolean) => void;
}

const ACCEPTED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_FILE_BYTES = 5 * 1024 * 1024;

export function FreshnessScan({
  foodTitle,
  foodCategory,
  currentExpiryHours,
  previewUrl,
  screeningResult,
  manualHygieneConfirmed,
  resetKey = 0,
  onPreviewChange,
  onResultChange,
  onApplyShelfLife,
  onManualHygieneChange,
}: FreshnessScanProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [appliedEstimate, setAppliedEstimate] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (resetKey > 0) {
      setSelectedFile(null);
      setError(null);
      setAppliedEstimate(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  }, [resetKey]);

  const acceptFile = (file: File | null) => {
    setError(null);
    setAppliedEstimate(false);
    onResultChange(null);

    if (!file) {
      setSelectedFile(null);
      onPreviewChange('');
      return;
    }
    if (!ACCEPTED_TYPES.has(file.type)) {
      setError('Upload a JPEG, PNG, or WebP photograph of the surplus food.');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError('Photo must be 5 MB or smaller.');
      return;
    }

    setSelectedFile(file);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onPreviewChange(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    acceptFile(e.target.files?.[0] ?? null);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const droppedFile = e.dataTransfer.files?.[0] ?? null;
    acceptFile(droppedFile);
  };

  const handleClearPhoto = () => {
    setSelectedFile(null);
    setError(null);
    setAppliedEstimate(false);
    onPreviewChange('');
    onResultChange(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleRunScan = async () => {
    if (!selectedFile) {
      setError('Choose or drop a food photo first to run the Freshness Scan.');
      return;
    }
    setScanning(true);
    setError(null);
    setAppliedEstimate(false);

    try {
      const result = await api.predictQuality({
        file: selectedFile,
        title: foodTitle.trim() || 'Surplus Food Batch',
        category: foodCategory,
      });
      onResultChange(result);

      if (
        result.safety_approved &&
        typeof result.estimated_shelf_life_hours === 'number' &&
        result.estimated_shelf_life_hours > 0
      ) {
        onApplyShelfLife(result.estimated_shelf_life_hours);
        setAppliedEstimate(true);
      }
    } catch (err) {
      const errorObj = err as Error & { result?: QualityScreeningResult };
      if (errorObj.result) {
        onResultChange(errorObj.result);
      }
      setError(errorObj.message || 'Freshness Scan could not complete.');
    } finally {
      setScanning(false);
    }
  };

  const handleApplyEstimatedWindow = () => {
    if (
      screeningResult &&
      typeof screeningResult.estimated_shelf_life_hours === 'number' &&
      screeningResult.estimated_shelf_life_hours > 0
    ) {
      onApplyShelfLife(screeningResult.estimated_shelf_life_hours);
      setAppliedEstimate(true);
    }
  };

  const isExplicitlyBlocked =
    screeningResult !== null &&
    !screeningResult.safety_approved &&
    screeningResult.status !== 'Manual Verification Required';

  const shelfLifeValue = screeningResult?.estimated_shelf_life_hours ?? null;
  const matchesFormWindow =
    shelfLifeValue !== null &&
    shelfLifeValue > 0 &&
    Math.abs(Number(currentExpiryHours) - shelfLifeValue) < 0.01;

  return (
    <div
      data-testid="freshness-scan"
      className="p-5 rounded-md bg-[#FBF4E8] border border-[#8A7E70]/45 space-y-4"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ScanLine className="w-4 h-4 text-[#C1440E]" aria-hidden="true" />
          <h3 className="text-sm font-bold text-[#201912]">
            Freshness Scan · AI Quality &amp; Shelf-Life Estimate
          </h3>
        </div>
        <span className="text-xs text-[#8A7E70]">JPEG / PNG / WebP · max 5 MB</span>
      </div>

      {/* Upload / Drop Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={`rounded border-2 border-dashed p-4 transition-colors ${
          dragging
            ? 'border-[#C1440E] bg-[#FFFBF4]'
            : 'border-[#8A7E70]/45 bg-[#FFFBF4]/80'
        }`}
      >
        <input
          ref={fileInputRef}
          id="donor-photo-input"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          onChange={handleInputChange}
          className="sr-only"
        />

        {!previewUrl ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded bg-[#201912]/10 text-[#201912] flex items-center justify-center shrink-0">
                <Camera className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <p className="text-sm font-semibold text-[#201912]">
                  Upload or drop a photo of the surplus food
                </p>
                <p className="text-xs text-[#8A7E70] mt-0.5">
                  AI inspects freshness, packaging cleanliness, and estimates safe remaining shelf
                  life in hours.
                </p>
              </div>
            </div>
            <label
              htmlFor="donor-photo-input"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded bg-[#201912] text-[#FFFBF4] text-xs font-semibold hover:bg-[#3A2E22] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              Choose Food Photo
            </label>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center">
            <div className="relative w-28 h-20 rounded overflow-hidden border border-[#8A7E70]/40 bg-[#EFE6D6] shrink-0">
              <img
                src={previewUrl}
                alt="Surplus food photo queued for Freshness Scan"
                className="w-full h-full object-cover"
              />
            </div>

            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-[#201912] truncate">
                {selectedFile?.name || 'Food photo attached'}
              </p>
              <p className="text-xs text-[#8A7E70] mt-0.5">
                {selectedFile ? `${Math.max(1, Math.round(selectedFile.size / 1024))} KB` : ''}{' '}
                · Ready for visual freshness and shelf-life scan
              </p>

              <div className="flex flex-wrap items-center gap-2.5 mt-2.5">
                <button
                  type="button"
                  disabled={!selectedFile || scanning}
                  onClick={handleRunScan}
                  data-testid="run-ai-check-btn"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-[#C1440E] text-[#FFFBF4] text-xs font-semibold hover:bg-[#E05E22] disabled:opacity-55 transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  {scanning ? 'Scanning Freshness...' : screeningResult ? 'Re-Run Freshness Scan' : 'Run Freshness Scan'}
                </button>

                <label
                  htmlFor="donor-photo-input"
                  className="px-3 py-2 rounded border border-[#8A7E70]/50 text-xs font-semibold text-[#201912] hover:bg-[#FBF4E8] cursor-pointer"
                >
                  Replace
                </label>

                <button
                  type="button"
                  onClick={handleClearPhoto}
                  className="inline-flex items-center gap-1 px-2.5 py-2 rounded text-xs font-semibold text-[#8A7E70] hover:text-[#B91C1C] cursor-pointer"
                  aria-label="Remove uploaded food photo"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Remove
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Scan Result: Quality & Shelf-Life Readout */}
      {screeningResult && (
        <div
          data-testid="ai-screening-verdict"
          className={`rounded border p-4 space-y-3 ${
            screeningResult.safety_approved
              ? 'bg-[#FFFBF4] border-[#166534]/55'
              : screeningResult.status === 'Manual Verification Required'
                ? 'bg-[#FFFBF4] border-[#B45309]/55'
                : 'bg-[#FEF2F2] border-[#B91C1C]/55'
          }`}
        >
          {/* 3-Column Metrics Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pb-3 border-b border-[#8A7E70]/25">
            <div>
              <p className="text-[11px] font-semibold text-[#8A7E70]">Quality Verdict</p>
              <p
                className={`text-sm font-bold mt-0.5 flex items-center gap-1.5 ${
                  screeningResult.safety_approved
                    ? 'text-[#166534]'
                    : screeningResult.status === 'Manual Verification Required'
                      ? 'text-[#B45309]'
                      : 'text-[#B91C1C]'
                }`}
              >
                {screeningResult.safety_approved ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                ) : (
                  <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
                )}
                <span>{screeningResult.status}</span>
              </p>
            </div>

            <div>
              <p className="text-[11px] font-semibold text-[#8A7E70]">Estimated Shelf Life</p>
              <p
                data-testid="freshness-shelf-life"
                className="font-mono-tabular text-sm font-bold text-[#201912] mt-0.5 flex items-center gap-1.5 whitespace-nowrap"
              >
                <Clock className="w-3.5 h-3.5 text-[#C1440E] shrink-0" aria-hidden="true" />
                <span>
                  {shelfLifeValue === null
                    ? '—'
                    : shelfLifeValue === 0
                      ? '0 hrs (Unsafe)'
                      : `${shelfLifeValue} hrs`}
                </span>
              </p>
              {screeningResult.source === 'fallback' && shelfLifeValue !== null && (
                <p className="text-[11px] text-[#8A7E70] mt-0.5">Category baseline</p>
              )}
            </div>

            <div>
              <p className="text-[11px] font-semibold text-[#8A7E70]">Quality &amp; Confidence</p>
              <p className="font-mono-tabular text-sm font-bold text-[#201912] mt-0.5">
                {screeningResult.quality_score !== null
                  ? `${screeningResult.quality_score}/100 · ${Math.round(screeningResult.confidence * 100)}%`
                  : 'Manual Check'}
              </p>
            </div>
          </div>

          {/* Assessment & Storage Guidance */}
          <div className="space-y-1 text-xs text-[#3A2E22]">
            <p className="leading-relaxed">{screeningResult.recommendation}</p>
            {screeningResult.storage_guidance && (
              <p className="text-[#8A7E70]">
                <span className="font-semibold text-[#201912]">Storage guidance:</span>{' '}
                {screeningResult.storage_guidance}
              </p>
            )}
          </div>

          {/* Sync Estimated Shelf Life into Safe Window Input */}
          {shelfLifeValue !== null && shelfLifeValue > 0 && !isExplicitlyBlocked && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#8A7E70]/20 text-xs">
              {matchesFormWindow ? (
                <span className="font-semibold text-[#166534]">
                  {appliedEstimate
                    ? `Safe Window updated to ${shelfLifeValue} hours from Freshness Scan.`
                    : `Safe Window matches estimated ${shelfLifeValue} hours.`}
                </span>
              ) : (
                <>
                  <span className="text-[#3A2E22]/85">
                    Use the {shelfLifeValue}-hour shelf-life estimate for this donation?
                  </span>
                  <button
                    type="button"
                    onClick={handleApplyEstimatedWindow}
                    data-testid="apply-shelf-life-btn"
                    className="px-3 py-1.5 rounded bg-[#201912] text-[#FFFBF4] font-semibold hover:bg-[#3A2E22] cursor-pointer"
                  >
                    Apply {shelfLifeValue}h to Safe Window
                  </button>
                </>
              )}
            </div>
          )}

          {isExplicitlyBlocked && (
            <p className="text-xs font-semibold text-[#B91C1C] pt-1">
              Publishing is blocked because this batch did not meet the visual food-safety
              threshold. Please inspect the items or upload a clearer photo of safe surplus food.
            </p>
          )}
        </div>
      )}

      {error && (
        <p role="alert" className="text-xs font-semibold text-[#B91C1C]">
          {error}
        </p>
      )}

      {/* Donor Self-Certification Fallback Gate */}
      {!screeningResult?.safety_approved && !isExplicitlyBlocked && (
        <label className="flex items-start gap-2.5 pt-2 border-t border-[#8A7E70]/25 text-xs text-[#3A2E22] cursor-pointer">
          <input
            type="checkbox"
            checked={manualHygieneConfirmed}
            onChange={(e) => onManualHygieneChange(e.target.checked)}
            data-testid="manual-hygiene-checkbox"
            className="mt-0.5 accent-[#C1440E]"
          />
          <span>
            I confirm this food is freshly prepared, stored hygienically in clean sealed containers,
            and safe for immediate community redistribution (manual inspection will also occur at
            volunteer handover).
          </span>
        </label>
      )}
    </div>
  );
}
