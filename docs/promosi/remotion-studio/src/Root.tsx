import { Composition } from 'remotion';
import { AdilPromo, TOTAL_DURATION_FRAMES } from './AdilPromo';

export const RemotionRoot = () => {
  return (
    <>
      <Composition
        id="AdilPromo16x9"
        component={AdilPromo}
        durationInFrames={TOTAL_DURATION_FRAMES}
        fps={30}
        width={1920}
        height={1080}
        defaultProps={{ orientation: 'landscape' as const, hasAudio: false }}
      />
      <Composition
        id="AdilPromo9x16"
        component={AdilPromo}
        durationInFrames={TOTAL_DURATION_FRAMES}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{ orientation: 'portrait' as const, hasAudio: false }}
      />
    </>
  );
};
