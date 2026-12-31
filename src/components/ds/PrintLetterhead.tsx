import { Printer } from 'lucide-react';
import { appAssetUrl } from '../../lib/assets';
import { KlbaLogo } from './KlbaLogo';
import { Button, KNumberTag } from './Primitives';

interface PrintLetterheadProps {
  showPrintButton?: boolean;
  herdNumber?: string;
}

export function PrintLetterhead({
  showPrintButton = true,
  herdNumber = 'HRD-NKU-00412',
}: PrintLetterheadProps) {
  return (
    <div className="space-y-4">
      {showPrintButton && (
        <div className="no-print flex flex-wrap items-center justify-between gap-3">
          <p className="text-[14px] text-[var(--text-muted)]">
            Standard letterhead for KLBA certificates and official correspondence.
          </p>
          <Button variant="primary" onClick={() => window.print()}>
            <Printer className="w-4 h-4" aria-hidden="true" />
            Print Letterhead
          </Button>
        </div>
      )}

      <article
        className="print-letterhead-sheet rounded-[12px] border border-[var(--line)] bg-white text-[#111111] p-6 sm:p-10"
        aria-label="Official KLBA Print Letterhead"
      >
        {/* Official Header */}
        <header className="pb-4 border-b-2 border-[#111111]">
          <div className="flex flex-col sm:flex-row items-center gap-4">
            <div className="shrink-0">
              <KlbaLogo size={104} className="p-[3px]" />
            </div>
            <div className="flex-1 text-center leading-snug">
              <p className="text-[18px] sm:text-[20px] font-bold tracking-tight text-[#111111]">
                KENYA LIVESTOCK BREEDERS ASSOCIATION
              </p>
              <p className="mt-1 text-[14px] sm:text-[15px] font-bold text-[#111111]">
                KENYA STUD BOOK AND DAIRY RECORDING SERVICE OF KENYA
              </p>
              <p className="mt-1.5 text-[12px] sm:text-[13px] font-normal text-[#111111]">
                P.O BOX 478 - 20100, NAKURU, 20100 KENYA. TEL: +254 768 279 529, +254 051 2216996
              </p>
              <p className="text-[12px] sm:text-[13px] font-normal text-[#111111]">
                Email: info@klba.or.ke, www.klba.or.ke
              </p>
            </div>
            <div className="hidden sm:block w-[104px] shrink-0" aria-hidden="true" />
          </div>
        </header>

        {/* Sample Body Area */}
        <div className="py-8 space-y-4 text-[14px] leading-relaxed text-[#111111]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-bold">REF: KLBA/KSB/SAMPLE/2026</p>
            <p>Date: 23 December 2026</p>
          </div>
          <p className="font-bold">TO: Registered Breeder / Member (Herd No. {herdNumber})</p>
          <p className="font-bold underline">RE: REGISTRATION CERTIFICATE &amp; OFFICIAL CORRESPONDENCE</p>
          <p>
            Official template used for Kenya Stud Book registration certificates, lactation records, and member correspondence.
          </p>
          <p className="flex flex-wrap items-center gap-2">
            Sample Registered Identifier: <KNumberTag value="K25006395" />
          </p>
          <p className="pt-4">
            Yours faithfully,
          </p>
          <div className="pt-1.5">
            <img
              src={appAssetUrl('/assets/klba-editor-signature.png')}
              alt="Official KLBA Signature"
              className="h-14 w-auto max-w-[192px] object-contain object-left -mb-1 select-none pointer-events-none"
            />
            <div className="w-48 border-b border-[#111111] mb-1" />
            <p className="font-bold">Registrar — Kenya Stud Book</p>
          </div>
        </div>

        {/* Official Footer on Every Printed Page */}
        <footer className="print-footer-fixed pt-3 border-t border-[#111111] text-[12px] leading-snug text-center text-[#111111]">
          <p>
            NB: Cheques to be written in favour of &ldquo;KENYA STUD BOOK&rdquo; for further queries you can send us email to info@klba.or.ke. Always remember to quote your Herd Number for all correspondences made to KLBA.
          </p>
        </footer>
      </article>
    </div>
  );
}
