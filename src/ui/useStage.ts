import { useContext } from 'react';
import { useWindowDimensions } from 'react-native';
import { StageContext, type Stage } from './stage';

/**
 * The field a screen is laid out on. Inside the game this is the stage, which on a tablet or a
 * monitor is the fixed field and not the window. Read sizes from here, never from the window:
 * a menu that measures the window lays itself out for a screen the stage is not drawn at.
 */
export function useStage(): Stage {
  const stage = useContext(StageContext);
  const window = useWindowDimensions();
  return stage ?? { width: window.width, height: window.height, scale: 1 };
}
