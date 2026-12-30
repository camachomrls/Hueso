import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Image,
  Platform,
  StyleSheet,
  View,
  type ImageSourcePropType,
} from 'react-native';
import stageDrums from '../../../assets/images/stage-drums.jpg';
import stageGuitar from '../../../assets/images/stage-guitar.jpg';
import stageHero from '../../../assets/images/stage-hero.jpg';
import stageMarimba from '../../../assets/images/stage-marimba.jpg';
import stageSax from '../../../assets/images/stage-sax.jpg';
import { radii, spacing } from '../../theme/tokens';

const SLIDES: ImageSourcePropType[] = [stageHero, stageMarimba, stageSax, stageGuitar, stageDrums];

const SLIDE_INTERVAL_MS = 5500;
const FADE_DURATION_MS = 800;

export interface AuthHeroCarouselProps {
  showIndicators?: boolean;
  indicatorPosition?: 'top-right' | 'bottom-right';
  topOffset?: number;
}

export function AuthHeroCarousel({
  showIndicators = false,
  indicatorPosition = 'top-right',
  topOffset = spacing.md,
}: AuthHeroCarouselProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(false);

  const opacitiesRef = useRef<Animated.Value[]>(
    SLIDES.map((_, idx) => new Animated.Value(idx === 0 ? 1 : 0)),
  );
  const currentIndexRef = useRef(0);

  useEffect(() => {
    let mounted = true;

    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.matchMedia) {
      const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
      setReduceMotion(mql.matches);
      const listener = (event: MediaQueryListEvent) => {
        if (mounted) {
          setReduceMotion(event.matches);
        }
      };
      mql.addEventListener?.('change', listener);
      return () => {
        mounted = false;
        mql.removeEventListener?.('change', listener);
      };
    }

    void AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (mounted) {
          setReduceMotion(enabled);
        }
      })
      .catch(() => {
        // Default to false if unavailable
      });

    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      if (mounted) {
        setReduceMotion(enabled);
      }
    });

    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (reduceMotion) {
      return;
    }

    const useNativeDriver = Platform.OS !== 'web';
    const interval = setInterval(() => {
      const prevIndex = currentIndexRef.current;
      const nextIndex = (prevIndex + 1) % SLIDES.length;
      const prevOpacity = opacitiesRef.current[prevIndex];
      const nextOpacity = opacitiesRef.current[nextIndex];
      if (!prevOpacity || !nextOpacity) {
        return;
      }

      currentIndexRef.current = nextIndex;
      setActiveIndex(nextIndex);

      Animated.parallel([
        Animated.timing(nextOpacity, {
          toValue: 1,
          duration: FADE_DURATION_MS,
          useNativeDriver,
        }),
        Animated.timing(prevOpacity, {
          toValue: 0,
          duration: FADE_DURATION_MS,
          useNativeDriver,
        }),
      ]).start();
    }, SLIDE_INTERVAL_MS);

    return () => {
      clearInterval(interval);
    };
  }, [reduceMotion]);

  return (
    <View style={styles.root} pointerEvents="none">
      {SLIDES.map((source, idx) => (
        <Animated.View
          key={idx}
          style={[
            styles.slide,
            {
              opacity: opacitiesRef.current[idx] ?? 0,
            },
          ]}
        >
          <Image source={source} style={styles.image} resizeMode="cover" fadeDuration={0} />
        </Animated.View>
      ))}

      {showIndicators && !reduceMotion ? (
        <View
          style={[
            styles.indicators,
            indicatorPosition === 'top-right'
              ? { top: topOffset, right: spacing.lg }
              : { bottom: spacing.xxl, right: spacing.xxl },
          ]}
        >
          {SLIDES.map((_, idx) => {
            const isActive = idx === activeIndex;
            return (
              <View
                key={idx}
                style={[styles.dot, isActive ? styles.dotActive : styles.dotInactive]}
              />
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    overflow: 'hidden',
  },
  slide: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  indicators: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    zIndex: 3,
  },
  dot: {
    height: 4,
    borderRadius: radii.full,
  },
  dotActive: {
    width: 16,
    backgroundColor: '#E5A03C',
    opacity: 0.95,
  },
  dotInactive: {
    width: 4,
    backgroundColor: 'rgba(245, 242, 235, 0.45)',
  },
});
