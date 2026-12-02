import { CapabilityReport, QualityPreset } from './types';

export function detectBrowserCapabilities(): CapabilityReport {
  const warnings: string[] = [];
  let webgl2Supported = false;
  let isSoftwareGl = false;
  let rendererName = 'Unknown GPU';
  let maxTextureSize = 2048;

  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (gl) {
      webgl2Supported = true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      rendererName = String(gl.getParameter(param) || 'WebGL2 Renderer');
      maxTextureSize = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE) || 2048);
      isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererName);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    } else {
      warnings.push('WebGL 2 context could not be initialized on this browser.');
    }
  } catch {
    warnings.push('Hardware graphics probe failed.');
  }

  const isTouchDevice =
    typeof window !== 'undefined' &&
    ('ontouchstart' in window || navigator.maxTouchPoints > 0) &&
    window.innerWidth < 1024;

  if (isSoftwareGl) {
    warnings.push('Software WebGL renderer detected — reduced shadow and pixel-ratio profile active.');
  }
  if (isTouchDevice) {
    warnings.push('Compact viewport detected — desktop keyboard/mouse or gamepad is recommended.');
  }

  const recommendedPreset = isSoftwareGl || isTouchDevice ? QualityPreset.Low : QualityPreset.High;

  return {
    webgl2Supported,
    isSoftwareGl,
    rendererName,
    maxTextureSize,
    recommendedPreset,
    isTouchDevice,
    warnings,
  };
}
