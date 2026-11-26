import { CONOSCOPE_FS, CONOSCOPE_VERTEX_SHADER } from './conoscopeShaders';
import { createProgram, createSpectralLUT, LUT_R_MAX_NM, type SpectralLUT } from './renderer';

export interface ConoscopeState {
  opticKind: 0 | 1 | 2;
  twoVDeg: number;
  birefringence: number;
  thicknessMm: number;
  stageDeg: number;
  timeMs: number;
}

export class ConoscopeRenderer {
  readonly canvas: HTMLCanvasElement;
  readonly gl: WebGL2RenderingContext;
  private program: WebGLProgram;
  private vao: WebGLVertexArrayObject;
  private lut: SpectralLUT | null;
  private uniforms: Record<string, WebGLUniformLocation | null> = {};
  state: ConoscopeState = {
    opticKind: 1,
    twoVDeg: 60,
    birefringence: 0.009,
    thicknessMm: 0.03,
    stageDeg: 45,
    timeMs: 0
  };

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('当前浏览器或设备未启用 WebGL2');
    this.gl = gl;
    this.lut = createSpectralLUT(gl);
    this.program = createProgram(gl, CONOSCOPE_VERTEX_SHADER, CONOSCOPE_FS);
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    for (const name of [
      'uResolution',
      'uOpticKind',
      'uTwoVDeg',
      'uBirefringence',
      'uThicknessMm',
      'uStageDeg',
      'uRMax',
      'uLUT',
      'uUseLut',
      'uTime'
    ]) {
      this.uniforms[name] = gl.getUniformLocation(this.program, name);
    }
  }

  update(patch: Partial<ConoscopeState>): void {
    Object.assign(this.state, patch);
  }

  render(timeMs?: number): void {
    if (typeof timeMs === 'number') this.state.timeMs = timeMs;
    const gl = this.gl;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    const width = Math.max(1, Math.round(this.canvas.clientWidth * dpr));
    const height = Math.max(1, Math.round(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
    gl.viewport(0, 0, width, height);
    gl.clearColor(0.004, 0.005, 0.008, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(this.program);
    gl.bindVertexArray(this.vao);
    gl.uniform2f(this.uniforms.uResolution, width, height);
    gl.uniform1i(this.uniforms.uOpticKind, this.state.opticKind);
    gl.uniform1f(this.uniforms.uTwoVDeg, this.state.twoVDeg);
    gl.uniform1f(this.uniforms.uBirefringence, this.state.birefringence);
    gl.uniform1f(this.uniforms.uThicknessMm, this.state.thicknessMm);
    gl.uniform1f(this.uniforms.uStageDeg, this.state.stageDeg);
    gl.uniform1f(this.uniforms.uRMax, LUT_R_MAX_NM);
    gl.uniform1i(this.uniforms.uUseLut, this.lut ? 1 : 0);
    gl.uniform1f(this.uniforms.uTime, this.state.timeMs);
    if (this.lut && this.uniforms.uLUT) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.lut.texture);
      gl.uniform1i(this.uniforms.uLUT, 0);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
  }

  dispose(): void {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
