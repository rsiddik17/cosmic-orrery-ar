declare module 'mind-ar/dist/mindar-image-three.prod.js' {
  export class MindARThree {
    constructor(options: Record<string, unknown>);
    renderer: import('three').WebGLRenderer;
    scene: import('three').Scene;
    camera: import('three').Camera;
    video?: HTMLVideoElement;
    addAnchor(targetIndex: number): {
      group: import('three').Group;
      onTargetFound: (() => void) | null;
      onTargetLost: (() => void) | null;
    };
    start(): Promise<void>;
    stop(): void;
  }
}
