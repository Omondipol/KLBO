import { useEffect, useState } from 'react';
import { CheckCircle2, AlertTriangle, XCircle, ArrowLeft, ShieldCheck } from 'lucide-react';
import { KlbaLogo } from '../ds/KlbaLogo';
import { Button, Card, KNumberTag, SkeletonCard } from '../ds/Primitives';
import { foundationApi, type PublicVerifyCertResponse } from '../../lib/foundationApi';

interface PublicVerifyCertPageProps {
  certNumber: string;
  version?: number | null;
  onGoHome: () => void;
}

export function PublicVerifyCertPage({
  certNumber,
  version,
  onGoHome,
}: PublicVerifyCertPageProps) {
  const [data, setData] = useState<PublicVerifyCertResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    foundationApi
      .verifyCertificatePublic(certNumber, version)
      .then((res) => {
        if (!active) return;
        setData(res);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Certificate not found in the KLBA registry.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [certNumber, version]);

  return (
    <div className="min-h-screen bg-[#F5F7F2] text-[#111111] flex flex-col">
      <header className="bg-white border-b border-[#D9DED5]">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <KlbaLogo size={68} />
            <div>
              <div className="text-sm font-bold tracking-tight text-[#111111]">
                Kenya Livestock Breeders Association
              </div>
              <div className="text-xs text-[#585858]">
                Official Certificate Verification Portal
              </div>
            </div>
          </div>
          <Button variant="secondary" onClick={onGoHome}>
            <ArrowLeft className="w-4 h-4 mr-1.5" />
            Portal
          </Button>
        </div>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#3E7D1F]">
          <ShieldCheck className="w-4 h-4" />
          Kenya Stud Book Public Registry Check
        </div>

        {loading && <SkeletonCard />}

        {!loading && error && (
          <Card className="p-6 border-[#7B1113]/30 bg-white">
            <div className="flex items-start gap-3">
              <XCircle className="w-7 h-7 text-[#7B1113] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h1 className="text-xl font-bold text-[#7B1113]">Certificate Not Found</h1>
                <p className="text-sm text-[#444444]">
                  No official KLBA record matched{' '}
                  <span className="font-mono font-semibold">{certNumber}</span>.
                </p>
                <p className="text-xs text-[#666666] pt-1">{error}</p>
              </div>
            </div>
          </Card>
        )}

        {!loading && data && (
          <>
            {data.valid ? (
              <div className="rounded-xl border border-[#3E7D1F] bg-[#F1FAE9] p-5 flex items-start gap-3.5">
                <CheckCircle2 className="w-7 h-7 text-[#3E7D1F] shrink-0 mt-0.5" />
                <div>
                  <h1 className="text-xl font-bold text-[#24520E]">
                    VALID — Current Active Certificate
                  </h1>
                  <p className="text-sm text-[#2F5E17] mt-0.5">
                    Certificate <span className="font-mono font-semibold">{data.certNumber}</span>{' '}
                    (Version {data.version}) is authentic and is the latest active version issued by
                    the Kenya Stud Book.
                  </p>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-[#7B1113] bg-[#FDF2F2] p-5 flex items-start gap-3.5">
                <AlertTriangle className="w-7 h-7 text-[#7B1113] shrink-0 mt-0.5" />
                <div>
                  <h1 className="text-xl font-bold text-[#7B1113]">
                    {data.status === 'revoked'
                      ? 'REVOKED — No Longer Valid'
                      : `SUPERSEDED — Version ${data.version} Replaced`}
                  </h1>
                  <p className="text-sm text-[#611012] mt-0.5">
                    {data.status === 'revoked'
                      ? 'This certificate has been revoked by KLBA.'
                      : `This printed copy (Version ${data.version}) has been superseded by a newer official Version ${data.latestVersion}. Always rely on the latest version below.`}
                  </p>
                </div>
              </div>
            )}

            <Card className="p-6 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E6ECE1]">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wide text-[#585858]">
                    {data.type === 'lactation'
                      ? 'Lactation Certificate'
                      : 'Certificate of Registration'}
                  </div>
                  <div className="text-2xl font-bold font-mono text-[#111111] mt-0.5">
                    {data.certNumber}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs text-[#585858]">Scanned Copy Version</div>
                  <div className="text-sm font-bold text-[#111111]">
                    v{data.version}
                    {!data.isLatest ? ` (Latest: v${data.latestVersion})` : ''}
                  </div>
                </div>
              </div>

              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4 pt-5 text-sm">
                <div>
                  <dt className="text-xs font-semibold uppercase text-[#585858]">Animal Name</dt>
                  <dd className="font-bold text-[#111111] mt-0.5">{data.animalName}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase text-[#585858]">
                    System ID (K Number)
                  </dt>
                  <dd className="mt-0.5">
                    <KNumberTag value={data.kNumber} />
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase text-[#585858]">
                    Breed Herd Book No.
                  </dt>
                  <dd className="font-mono font-semibold text-[#111111] mt-0.5">
                    {data.regNumber}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase text-[#585858]">Breed & Grade</dt>
                  <dd className="font-semibold text-[#111111] mt-0.5">
                    {data.breed} · {data.animalClass}
                  </dd>
                </div>
                {data.herdNumber && (
                  <div>
                    <dt className="text-xs font-semibold uppercase text-[#585858]">Herd Number</dt>
                    <dd className="font-mono font-semibold text-[#111111] mt-0.5">
                      {data.herdNumber}
                    </dd>
                  </div>
                )}
                <div>
                  <dt className="text-xs font-semibold uppercase text-[#585858]">
                    Scanned Version Issued
                  </dt>
                  <dd className="text-[#111111] mt-0.5">
                    {new Date(data.issuedAt).toLocaleDateString('en-GB', {
                      day: '2-digit',
                      month: 'long',
                      year: 'numeric',
                    })}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase text-[#585858]">
                    Latest Active Version Issued
                  </dt>
                  <dd className="text-[#111111] mt-0.5">
                    {new Date(data.latestIssuedAt).toLocaleDateString('en-GB', {
                      day: '2-digit',
                      month: 'long',
                      year: 'numeric',
                    })}
                  </dd>
                </div>
              </dl>
            </Card>
          </>
        )}
      </main>

      <footer className="border-t border-[#D9DED5] bg-white py-4 text-center text-xs text-[#585858]">
        Kenya Livestock Breeders Association · P.O Box 478 - 20100, Nakuru, Kenya · info@klba.or.ke
      </footer>
    </div>
  );
}
