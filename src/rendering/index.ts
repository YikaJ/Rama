// Public entry point for a scene. No world, models, routes or UI are
// constructed on import. Each mounted world owns one engine and timeline.
export { createEngine, RenderEngine, type FrameMode, type TargetLayout } from './engine'
export { createSceneRenderer, reflections, type DepthLayers } from './film'
export { resolveGLSL } from './resolve'
export { profiles, readQuality, isQuality, type Quality } from '../quality'
export { SceneView, tierFor } from './visibility'
export { projectedPixels, detailDemand, SceneSlot, prepareOnce, frameSlice } from '../scene/residency'
export { Batch, visibleInstances, uploadInstances, uploadPrefix } from './instances'
export { distantPass } from './distant'
export { planarCapture } from './planar'
export {
  captureScene,
  preparePrograms,
  warmupPass,
  waitForUploads,
  withTarget,
  shaderTextures,
} from './passes'
export { toggleFrameMeter, FrameHistory, FrameStats, type Metrics } from './metrics'
export { windGLSL, plantShadowGLSL } from './foliage'
export { alphaAtlas } from './atlas'
export { grainMap } from './grain'
