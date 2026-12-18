import { loadFont as loadJakarta } from '@remotion/google-fonts/PlusJakartaSans';
import { loadFont as loadSyne } from '@remotion/google-fonts/Syne';
import { linearTiming, TransitionSeries } from '@remotion/transitions';
import { fade } from '@remotion/transitions/fade';
import {
  AbsoluteFill,
  Audio,
  Easing,
  Img,
  interpolate,
  OffthreadVideo,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';

const { fontFamily: syneFont } = loadSyne();
const { fontFamily: jakartaFont } = loadJakarta();

const TRANSITION_FRAMES = 12;
const INTRO_FRAMES = 75;
const FLOW_FRAMES = 108;
const UI_PORTAL_FRAMES = 114;
const UI_DISPLAY_FRAMES = 108;
const OUTRO_FRAMES = 90;

export const TOTAL_DURATION_FRAMES =
  INTRO_FRAMES +
  FLOW_FRAMES * 7 +
  UI_PORTAL_FRAMES +
  UI_DISPLAY_FRAMES +
  OUTRO_FRAMES -
  10 * TRANSITION_FRAMES;

export interface AdilPromoProps {
  orientation: 'landscape' | 'portrait';
  hasAudio: boolean;
}

function CornerBrand({ isPortrait }: { isPortrait: boolean }) {
  return (
    <div
      style={{
        position: 'absolute',
        top: isPortrait ? 64 : 48,
        left: isPortrait ? 56 : 72,
        display: 'flex',
        alignItems: 'center',
        gap: 14,
        zIndex: 20,
      }}
    >
      <Img
        src={staticFile('assets/adil-mark.png')}
        style={{ width: isPortrait ? 44 : 48, height: isPortrait ? 44 : 48, objectFit: 'contain' }}
      />
      <div
        style={{
          width: 1,
          height: 30,
          background: 'linear-gradient(180deg, #c9a252 0%, rgba(201,162,82,0.2) 100%)',
        }}
      />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
        <span
          style={{
            fontFamily: jakartaFont,
            fontWeight: 600,
            fontSize: isPortrait ? 13 : 12,
            letterSpacing: '0.24em',
            color: '#c9a252',
            textTransform: 'uppercase',
            lineHeight: 1,
          }}
        >
          PA SANGGAU
        </span>
        <span
          style={{
            fontFamily: syneFont,
            fontWeight: 700,
            fontSize: isPortrait ? 22 : 21,
            letterSpacing: '0.02em',
            color: '#faf9f6',
            lineHeight: 1,
          }}
        >
          ADIL
        </span>
      </div>
    </div>
  );
}

function KineticCopy({
  headline,
  subtitle,
  durationInFrames,
  isPortrait,
}: {
  headline: string[];
  subtitle: string;
  durationInFrames: number;
  isPortrait: boolean;
}) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const outStart = durationInFrames - 18;
  const exitProgress = interpolate(frame, [outStart, durationInFrames], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.in(Easing.cubic),
  });

  const subIn = spring({ fps, frame: frame - 10, config: { damping: 20, stiffness: 110 } });
  const subBlur = interpolate(subIn, [0, 1], [8, 0]) + exitProgress * 8;
  const subY = interpolate(subIn, [0, 1], [28, 0]) - exitProgress * 22;
  const subOpacity = interpolate(subIn, [0, 1], [0, 1]) * (1 - exitProgress);

  return (
    <div
      style={{
        position: 'absolute',
        left: isPortrait ? 56 : 72,
        right: isPortrait ? 56 : 120,
        bottom: isPortrait ? 150 : 88,
        zIndex: 20,
        display: 'flex',
        flexDirection: 'column',
        gap: isPortrait ? 14 : 16,
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        {headline.map((line, i) => {
          const lineIn = spring({
            fps,
            frame: frame - i * 4,
            config: { damping: 18, stiffness: 125 },
          });
          const y = interpolate(lineIn, [0, 1], [54, 0]) - exitProgress * 36;
          const blur = interpolate(lineIn, [0, 1], [10, 0]) + exitProgress * 10;
          const opacity = interpolate(lineIn, [0, 1], [0, 1]) * (1 - exitProgress);

          return (
            <div key={line} style={{ overflow: 'hidden', paddingBottom: 4 }}>
              <div
                style={{
                  fontFamily: syneFont,
                  fontWeight: 700,
                  fontSize: isPortrait ? 56 : 64,
                  lineHeight: 1.04,
                  letterSpacing: '-0.025em',
                  color: '#faf9f6',
                  transform: `translateY(${y}px)`,
                  filter: `blur(${blur}px)`,
                  opacity,
                  textShadow: '0 8px 32px rgba(0, 0, 0, 0.45)',
                }}
              >
                {line}
              </div>
            </div>
          );
        })}
      </div>

      <div
        style={{
          fontFamily: jakartaFont,
          fontWeight: 400,
          fontSize: isPortrait ? 26 : 24,
          lineHeight: 1.4,
          color: '#e2e6e4',
          maxWidth: isPortrait ? 860 : 720,
          transform: `translateY(${subY}px)`,
          filter: `blur(${subBlur}px)`,
          opacity: subOpacity,
          textShadow: '0 4px 20px rgba(0, 0, 0, 0.5)',
        }}
      >
        {subtitle}
      </div>
    </div>
  );
}

function FlowScene({
  videoFile,
  headline,
  subtitle,
  durationInFrames,
  isPortrait,
}: {
  videoFile: string;
  headline: string[];
  subtitle: string;
  durationInFrames: number;
  isPortrait: boolean;
}) {
  return (
    <AbsoluteFill style={{ backgroundColor: '#0b120f' }}>
      <OffthreadVideo
        src={staticFile(`assets/${videoFile}`)}
        muted
        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
      />
      <AbsoluteFill
        style={{
          background:
            'linear-gradient(180deg, rgba(11,18,15,0.45) 0%, rgba(11,18,15,0) 24%, rgba(11,18,15,0.12) 55%, rgba(11,18,15,0.88) 100%)',
        }}
      />
      <CornerBrand isPortrait={isPortrait} />
      <KineticCopy
        headline={headline}
        subtitle={subtitle}
        durationInFrames={durationInFrames}
        isPortrait={isPortrait}
      />
    </AbsoluteFill>
  );
}

function UiShowcaseScene({
  mode,
  isPortrait,
}: {
  mode: 'portal' | 'display';
  isPortrait: boolean;
}) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const enter = spring({ fps, frame, config: { damping: 18, stiffness: 95 } });
  const floatY = interpolate(frame, [0, 110], [16, -16], { extrapolateRight: 'clamp' });
  const rotY = mode === 'portal' ? interpolate(enter, [0, 1], [-18, -7]) : interpolate(enter, [0, 1], [12, 4]);
  const scale = interpolate(enter, [0, 1], [0.88, 1]);

  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#0b120f',
        backgroundImage:
          'radial-gradient(circle at 68% 44%, rgba(201,162,82,0.14) 0%, rgba(14,26,21,0.55) 45%, rgba(11,18,15,1) 100%)',
      }}
    >
      <CornerBrand isPortrait={isPortrait} />

      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: isPortrait ? 'column' : 'row',
          alignItems: 'center',
          justifyContent: 'center',
          padding: isPortrait ? '150px 56px 280px' : '80px 96px 80px 560px',
        }}
      >
        <div
          style={{
            transform: `perspective(1400px) rotateY(${rotY}deg) translateY(${floatY}px) scale(${scale})`,
            borderRadius: mode === 'portal' ? 38 : 14,
            padding: mode === 'portal' ? 12 : 10,
            background: 'linear-gradient(145deg, rgba(201,162,82,0.45), rgba(255,255,255,0.08))',
            boxShadow: '0 40px 100px rgba(0, 0, 0, 0.72)',
            opacity: enter,
          }}
        >
          <Img
            src={staticFile(mode === 'portal' ? 'assets/ui-portal.png' : 'assets/ui-display.png')}
            style={{
              width: mode === 'portal' ? (isPortrait ? 430 : 340) : isPortrait ? 880 : 940,
              height: 'auto',
              borderRadius: mode === 'portal' ? 28 : 8,
              display: 'block',
            }}
          />
        </div>
      </div>

      <KineticCopy
        headline={
          mode === 'portal'
            ? ['Terintegrasi Jadwal', 'SIPP Real-Time.']
            : ['Transparan, Akurat', '& Anti-Fake GPS.']
        }
        subtitle={
          mode === 'portal'
            ? 'Ambil nomor antrean dari ponsel tanpa aplikasi tambahan.'
            : 'QR dinamis 45 detik menjaga ketertiban ruang tunggu.'
        }
        durationInFrames={mode === 'portal' ? UI_PORTAL_FRAMES : UI_DISPLAY_FRAMES}
        isPortrait={isPortrait}
      />
    </AbsoluteFill>
  );
}

function BrandCardScene({
  variant,
  isPortrait,
}: {
  variant: 'intro' | 'outro';
  isPortrait: boolean;
}) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const logoIn = spring({ fps, frame, config: { damping: 16, stiffness: 110 } });
  const textIn = spring({ fps, frame: frame - 8, config: { damping: 18, stiffness: 110 } });
  const creditIn = spring({ fps, frame: frame - 18, config: { damping: 20, stiffness: 100 } });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#0b120f',
        backgroundImage:
          'radial-gradient(circle at 50% 45%, rgba(201,162,82,0.13) 0%, rgba(14,26,21,0.4) 45%, rgba(11,18,15,1) 100%)',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        padding: 64,
      }}
    >
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: isPortrait ? 20 : 18,
        }}
      >
        <Img
          src={staticFile('assets/adil-mark.png')}
          style={{
            width: isPortrait ? 136 : 124,
            height: isPortrait ? 136 : 124,
            objectFit: 'contain',
            transform: `scale(${interpolate(logoIn, [0, 1], [0.76, 1])})`,
            opacity: logoIn,
          }}
        />

        <span
          style={{
            fontFamily: jakartaFont,
            fontWeight: 600,
            fontSize: isPortrait ? 20 : 17,
            letterSpacing: '0.3em',
            color: '#c9a252',
            textTransform: 'uppercase',
            opacity: textIn,
            transform: `translateY(${interpolate(textIn, [0, 1], [18, 0])}px)`,
          }}
        >
          Pengadilan Agama Sanggau
        </span>

        <h1
          style={{
            margin: 0,
            fontFamily: syneFont,
            fontWeight: 800,
            fontSize: variant === 'intro' ? (isPortrait ? 112 : 116) : isPortrait ? 72 : 76,
            letterSpacing: '-0.03em',
            lineHeight: 0.96,
            color: '#faf9f6',
            opacity: textIn,
            transform: `translateY(${interpolate(textIn, [0, 1], [24, 0])}px)`,
          }}
        >
          ADIL
        </h1>

        <p
          style={{
            margin: 0,
            fontFamily: jakartaFont,
            fontWeight: 400,
            fontSize: isPortrait ? 28 : 26,
            color: '#d6dbd8',
            opacity: creditIn,
            transform: `translateY(${interpolate(creditIn, [0, 1], [16, 0])}px)`,
          }}
        >
          {variant === 'intro'
            ? 'Antrean Dinamis & Integrasi Lokasi'
            : 'Karya: Risky Kasmaja & Tim Inovasi PA Sanggau'}
        </p>

        {variant === 'outro' && (
          <p
            style={{
              margin: 0,
              marginTop: 6,
              fontFamily: jakartaFont,
              fontWeight: 500,
              fontSize: isPortrait ? 20 : 18,
              color: '#9aa39e',
              opacity: creditIn,
            }}
          >
            &copy; 2026 &middot; Melayani dengan Pasti &amp; Berkeadilan
          </p>
        )}
      </div>
    </AbsoluteFill>
  );
}

export function AdilPromo({ orientation, hasAudio }: AdilPromoProps) {
  const isPortrait = orientation === 'portrait';

  return (
    <AbsoluteFill style={{ backgroundColor: '#0b120f' }}>
      {hasAudio && <Audio src={staticFile('assets/master_audio.wav')} />}
      <TransitionSeries>
        <TransitionSeries.Sequence durationInFrames={INTRO_FRAMES}>
          <BrandCardScene variant="intro" isPortrait={isPortrait} />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition
          presentation={fade()}
          timing={linearTiming({ durationInFrames: TRANSITION_FRAMES })}
        />

        <TransitionSeries.Sequence durationInFrames={FLOW_FRAMES}>
          <FlowScene
            videoFile="01_fasad.mp4"
            headline={['Antrean Sidang', 'Lebih Tenang.']}
            subtitle="Tanpa berdesakan. Pantau giliran langsung dari ponsel."
            durationInFrames={FLOW_FRAMES}
            isPortrait={isPortrait}
          />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition
          presentation={fade()}
          timing={linearTiming({ durationInFrames: TRANSITION_FRAMES })}
        />

        <TransitionSeries.Sequence durationInFrames={FLOW_FRAMES}>
          <FlowScene
            videoFile="02_pihak.mp4"
            headline={['Daftar Cukup', 'Nama & NIK.']}
            subtitle="Terverifikasi otomatis dengan jadwal sidang hari ini."
            durationInFrames={FLOW_FRAMES}
            isPortrait={isPortrait}
          />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition
          presentation={fade()}
          timing={linearTiming({ durationInFrames: TRANSITION_FRAMES })}
        />

        <TransitionSeries.Sequence durationInFrames={UI_PORTAL_FRAMES}>
          <UiShowcaseScene mode="portal" isPortrait={isPortrait} />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition
          presentation={fade()}
          timing={linearTiming({ durationInFrames: TRANSITION_FRAMES })}
        />

        <TransitionSeries.Sequence durationInFrames={FLOW_FRAMES}>
          <FlowScene
            videoFile="05_ruang_tunggu.mp4"
            headline={['Ruang Tunggu', 'Nyaman & Tertib.']}
            subtitle="Tidak perlu berdesakan sambil menunggu giliran."
            durationInFrames={FLOW_FRAMES}
            isPortrait={isPortrait}
          />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition
          presentation={fade()}
          timing={linearTiming({ durationInFrames: TRANSITION_FRAMES })}
        />

        <TransitionSeries.Sequence durationInFrames={FLOW_FRAMES}>
          <FlowScene
            videoFile="03_qr.mp4"
            headline={['Check-In QR', 'Dinamis 45 Detik.']}
            subtitle="Prioritas otomatis bagi pihak yang telah sah tiba."
            durationInFrames={FLOW_FRAMES}
            isPortrait={isPortrait}
          />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition
          presentation={fade()}
          timing={linearTiming({ durationInFrames: TRANSITION_FRAMES })}
        />

        <TransitionSeries.Sequence durationInFrames={UI_DISPLAY_FRAMES}>
          <UiShowcaseScene mode="display" isPortrait={isPortrait} />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition
          presentation={fade()}
          timing={linearTiming({ durationInFrames: TRANSITION_FRAMES })}
        />

        <TransitionSeries.Sequence durationInFrames={FLOW_FRAMES}>
          <FlowScene
            videoFile="06_ptsp.mp4"
            headline={['Pelayanan Ramah', '& Terukur.']}
            subtitle="Petugas memantau kedatangan dan verifikasi secara transparan."
            durationInFrames={FLOW_FRAMES}
            isPortrait={isPortrait}
          />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition
          presentation={fade()}
          timing={linearTiming({ durationInFrames: TRANSITION_FRAMES })}
        />

        <TransitionSeries.Sequence durationInFrames={FLOW_FRAMES}>
          <FlowScene
            videoFile="07_ruang_sidang.mp4"
            headline={['Persidangan', 'Tepat Waktu.']}
            subtitle="Alur panggilan terstruktur menjaga wibawa ruang sidang."
            durationInFrames={FLOW_FRAMES}
            isPortrait={isPortrait}
          />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition
          presentation={fade()}
          timing={linearTiming({ durationInFrames: TRANSITION_FRAMES })}
        />

        <TransitionSeries.Sequence durationInFrames={FLOW_FRAMES}>
          <FlowScene
            videoFile="04_senja.mp4"
            headline={['Lebih Cepat,', 'Tertib & Pasti.']}
            subtitle="Kepastian jadwal sidang langsung di genggaman Anda."
            durationInFrames={FLOW_FRAMES}
            isPortrait={isPortrait}
          />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition
          presentation={fade()}
          timing={linearTiming({ durationInFrames: TRANSITION_FRAMES })}
        />

        <TransitionSeries.Sequence durationInFrames={OUTRO_FRAMES}>
          <BrandCardScene variant="outro" isPortrait={isPortrait} />
        </TransitionSeries.Sequence>
      </TransitionSeries>
    </AbsoluteFill>
  );
}
