import { buildSectionGeometry, VERTEX_STRIDE } from './geometry';
import {
  LUT_FRAGMENT_SHADER,
  LUT_VERTEX_SHADER,
  LINE_FRAGMENT_SHADER,
  LINE_VERTEX_SHADER,
  sectionFragmentShader,
  SECTION_VERTEX_SHADER
} from './shaders';
import type { ThinSection } from '../types';

export const LUT_R_MAX_NM = 8000;

export interface SectionRenderState {
  mode: 'ppl' | 'xpl';
  stageDeg: number;
  accessory: 'none' | 'gypsum' | 'wedge';
  wedgeRNm: number;
  accessoryAngleDeg: number;
  highlightId: number;
  exposure: number;
  showBoundaries: boolean;
  timeMs: number;
}

export const DEFAULT_SECTION_STATE: SectionRenderState = {
  mode: 'xpl',
  stageDeg: 45,
  accessory: 'none',
  wedgeRNm: 270,
  accessoryAngleDeg: 45,
  highlightId: -1,
  exposure: 1.22,
  showBoundaries: true,
  timeMs: 0
};

export interface SpectralLUT {
  texture: WebGLTexture;
  width: number;
  rMax: number;
}

export function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('无法创建 WebGL shader');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(`Shader 编译失败：\n${log}\n${source.split('\n').slice(0, 20).join('\n')}`);
  }
  return shader;
}

export function createProgram(gl: WebGL2RenderingContext, vsSource: string, fsSource: string): WebGLProgram {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSource);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSource);
  const program = gl.createProgram();
  if (!program) throw new Error('无法创建 WebGL program');
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(`Program 链接失败：${gl.getProgramInfoLog(program)}`);
  }
  return program;
}

export function createSpectralLUT(gl: WebGL2RenderingContext): SpectralLUT | null {
  const floatRender = gl.getExtension('EXT_color_buffer_float');
  if (!floatRender) return null;

  const width = 2048;
  const texture = gl.createTexture();
  if (!texture) return null;
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, width, 1, 0, gl.RGBA, gl.HALF_FLOAT, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(fbo);
    gl.deleteTexture(texture);
    return null;
  }

  const program = createProgram(gl, LUT_VERTEX_SHADER, LUT_FRAGMENT_SHADER);
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.useProgram(program);
  gl.uniform1f(gl.getUniformLocation(program, 'uRMax'), LUT_R_MAX_NM);
  gl.viewport(0, 0, width, 1);
  gl.disable(gl.BLEND);
  gl.drawArrays(gl.TRIANGLES, 0, 3);

  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteFramebuffer(fbo);
  gl.deleteVertexArray(vao);
  gl.deleteProgram(program);
  gl.bindTexture(gl.TEXTURE_2D, null);
  return { texture, width, rMax: LUT_R_MAX_NM };
}

interface ViewInfo {
  width: number;
  height: number;
  dpr: number;
  pixelsPerMM: number;
}

export class SectionRenderer {
  readonly canvas: HTMLCanvasElement;
  readonly gl: WebGL2RenderingContext;
  private readonly program: WebGLProgram;
  private readonly lineProgram: WebGLProgram;
  private readonly vao: WebGLVertexArrayObject;
  private readonly lineVao: WebGLVertexArrayObject;
  private readonly vbo: WebGLBuffer;
  private readonly lineBuffer: WebGLBuffer;
  private readonly lut: SpectralLUT | null;
  private readonly uniforms: Record<string, WebGLUniformLocation | null> = {};
  private readonly lineUniforms: Record<string, WebGLUniformLocation | null> = {};
  private section: ThinSection | null = null;
  private vertexCount = 0;
  private lineVertexCount = 0;
  private view: ViewInfo | null = null;
  state: SectionRenderState = { ...DEFAULT_SECTION_STATE };

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', {
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance'
    });
    if (!gl) throw new Error('当前浏览器或设备未启用 WebGL2');
    this.gl = gl;

    this.lut = createSpectralLUT(gl);
    this.program = createProgram(gl, SECTION_VERTEX_SHADER, sectionFragmentShader(Boolean(this.lut)));
    this.lineProgram = createProgram(gl, LINE_VERTEX_SHADER, LINE_FRAGMENT_SHADER);

    this.vao = gl.createVertexArray()!;
    this.vbo = gl.createBuffer()!;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    const attributes: Array<[number, number, number]> = [
      [0, 2, 0],
      [1, 1, 8],
      [2, 2, 12],
      [3, 4, 20],
      [4, 4, 36],
      [5, 1, 52],
      [6, 3, 56],
      [7, 3, 68],
      [8, 3, 80],
      [9, 2, 92],
      [10, 4, 100]
    ];
    for (const [location, size, offset] of attributes) {
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, VERTEX_STRIDE, offset);
    }

    this.lineVao = gl.createVertexArray()!;
    this.lineBuffer = gl.createBuffer()!;
    gl.bindVertexArray(this.lineVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.lineBuffer);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
    gl.bindVertexArray(null);

    for (const name of [
      'uResolution',
      'uSectionCenter',
      'uPixelsPerMM',
      'uStageDeg',
      'uMode',
      'uThicknessMm',
      'uAccessory',
      'uWedgeRNm',
      'uAccessoryAngleDeg',
      'uRMax',
      'uHighlightId',
      'uTime',
      'uExposure',
      'uLUT'
    ]) {
      this.uniforms[name] = gl.getUniformLocation(this.program, name);
    }
    for (const name of ['uResolution', 'uSectionCenter', 'uPixelsPerMM', 'uStageDeg', 'uColor']) {
      this.lineUniforms[name] = gl.getUniformLocation(this.lineProgram, name);
    }
  }

  setSection(section: ThinSection): void {
    this.section = section;
    const geometry = buildSectionGeometry(section);
    const gl = this.gl;
    this.vertexCount = geometry.vertexCount;
    this.lineVertexCount = geometry.lineVertexCount;

    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, geometry.vertices, gl.STATIC_DRAW);

    gl.bindVertexArray(this.lineVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.lineBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, geometry.lines, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
  }

  update(patch: Partial<SectionRenderState>): void {
    Object.assign(this.state, patch);
  }

  private resize(): ViewInfo {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    const cssW = Math.max(1, this.canvas.clientWidth);
    const cssH = Math.max(1, this.canvas.clientHeight);
    const width = Math.max(1, Math.round(cssW * dpr));
    const height = Math.max(1, Math.round(cssH * dpr));
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
    const section = this.section;
    const boundRadius = section ? Math.hypot(section.widthMm, section.heightMm) / 2 : 4.6;
    const fieldRadius = 0.47 * Math.min(width, height);
    const pixelsPerMM = fieldRadius / boundRadius;
    this.view = { width, height, dpr, pixelsPerMM };
    this.gl.viewport(0, 0, width, height);
    return this.view;
  }

  render(timeMs?: number): void {
    if (!this.section) return;
    if (typeof timeMs === 'number') this.state.timeMs = timeMs;
    const gl = this.gl;
    const view = this.resize();
    const section = this.section;

    gl.clearColor(0.006, 0.008, 0.012, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);

    gl.useProgram(this.program);
    gl.uniform2f(this.uniforms.uResolution, view.width, view.height);
    gl.uniform2f(this.uniforms.uSectionCenter, section.widthMm / 2, section.heightMm / 2);
    gl.uniform1f(this.uniforms.uPixelsPerMM, view.pixelsPerMM);
    gl.uniform1f(this.uniforms.uStageDeg, this.state.stageDeg);
    gl.uniform1i(this.uniforms.uMode, this.state.mode === 'ppl' ? 0 : 1);
    gl.uniform1f(this.uniforms.uThicknessMm, section.thicknessMm);
    gl.uniform1i(
      this.uniforms.uAccessory,
      this.state.accessory === 'gypsum' ? 1 : this.state.accessory === 'wedge' ? 2 : 0
    );
    gl.uniform1f(this.uniforms.uWedgeRNm, this.state.wedgeRNm);
    gl.uniform1f(this.uniforms.uAccessoryAngleDeg, this.state.accessoryAngleDeg);
    gl.uniform1f(this.uniforms.uRMax, LUT_R_MAX_NM);
    gl.uniform1i(this.uniforms.uHighlightId, this.state.highlightId);
    gl.uniform1f(this.uniforms.uTime, this.state.timeMs);
    gl.uniform1f(this.uniforms.uExposure, this.state.exposure);
    if (this.lut && this.uniforms.uLUT) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.lut.texture);
      gl.uniform1i(this.uniforms.uLUT, 0);
    }

    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES, 0, this.vertexCount);

    if (this.state.showBoundaries && this.lineVertexCount > 0) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(this.lineProgram);
      gl.uniform2f(this.lineUniforms.uResolution, view.width, view.height);
      gl.uniform2f(this.lineUniforms.uSectionCenter, section.widthMm / 2, section.heightMm / 2);
      gl.uniform1f(this.lineUniforms.uPixelsPerMM, view.pixelsPerMM);
      gl.uniform1f(this.lineUniforms.uStageDeg, this.state.stageDeg);
      if (this.state.mode === 'ppl') {
        gl.uniform4f(this.lineUniforms.uColor, 0.16, 0.115, 0.085, 0.58);
      } else {
        gl.uniform4f(this.lineUniforms.uColor, 0.0, 0.0, 0.0, 0.62);
      }
      gl.bindVertexArray(this.lineVao);
      gl.drawArrays(gl.LINES, 0, this.lineVertexCount);
      gl.disable(gl.BLEND);
    }
    gl.bindVertexArray(null);
  }

  screenToWorld(clientX: number, clientY: number): [number, number] | null {
    if (!this.section) return null;
    const view = this.resize();
    const rect = this.canvas.getBoundingClientRect();
    const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((clientY - rect.top) / rect.height) * 2 - 1;
    const dx = (nx * view.width) / (2 * view.pixelsPerMM);
    const dy = (ny * view.height) / (2 * view.pixelsPerMM);
    const a = (-this.state.stageDeg * Math.PI) / 180;
    const rx = dx * Math.cos(a) - dy * Math.sin(a);
    const ry = dx * Math.sin(a) + dy * Math.cos(a);
    return [this.section.widthMm / 2 + rx, this.section.heightMm / 2 + ry];
  }

  worldToClient(x: number, y: number): { x: number; y: number } | null {
    if (!this.section) return null;
    const view = this.resize();
    const rect = this.canvas.getBoundingClientRect();
    const dx = x - this.section.widthMm / 2;
    const dy = y - this.section.heightMm / 2;
    const a = (this.state.stageDeg * Math.PI) / 180;
    const rx = dx * Math.cos(a) - dy * Math.sin(a);
    const ry = dx * Math.sin(a) + dy * Math.cos(a);
    const nx = (rx * 2 * view.pixelsPerMM) / view.width;
    const ny = (ry * 2 * view.pixelsPerMM) / view.height;
    return {
      x: rect.left + (nx * 0.5 + 0.5) * rect.width,
      y: rect.top + (ny * 0.5 + 0.5) * rect.height
    };
  }

  dispose(): void {
    const ext = this.gl.getExtension('WEBGL_lose_context');
    ext?.loseContext();
  }
}
