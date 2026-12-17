import { useEffect, useRef } from 'react';
import { CANVAS, Game, Scale } from 'phaser';
import { P } from './pixel/palette.js';
import { HEIGHT, loadFont, WIDTH } from './scenes/kit.js';

/**
 * Runs one Phaser scene inside React. The picture is 320 by 180, or the SIZE of the scene. It grows in whole steps and only shrinks when the screen is too small.
 * `onReady` gets the scene once it is drawn. Remount (change `key`) to start over.
 */
export default function PhaserStage({ scene: SceneClass, data, onReady, label, fill = false, stretch = false }) {
  const holder = useRef(null);
  const latest = useRef(null);
  latest.current = { data, onReady };

  useEffect(() => {
    let game;
    let gone = false;
    const element = holder.current;
    const { w, h } = SceneClass.SIZE ?? { w: WIDTH, h: HEIGHT };
    const zoom = () => {
      const fit = Math.min(element.clientWidth / w, element.clientHeight / h);
      if (stretch) return 1; // CSS stretches the canvas to the whole area
      if (fill) return Math.max(0.25, fit); // use all the room, even between whole steps
      return fit >= 1 ? Math.floor(fit) : Math.max(0.25, fit);
    };

    loadFont().then(() => {
      if (gone) return;
      game = new Game({
        type: CANVAS,
        parent: element,
        width: w,
        height: h,
        pixelArt: true,
        antialias: false,
        roundPixels: true,
        render: { pixelArt: true, antialias: false, roundPixels: true },
        banner: false,
        audio: { noAudio: true },
        input: { keyboard: false },
        backgroundColor: P.ink,
        scale: { mode: Scale.NONE, zoom: zoom(), autoRound: true },
      });
      game.events.once('ready', () => {
        const canvas = game.canvas;
        const ctx = canvas?.getContext?.('2d');
        if (ctx) ctx.imageSmoothingEnabled = false;
        const scene = new SceneClass('main');
        scene.whenReady = () => !gone && latest.current.onReady?.(scene);
        game.scene.add('main', scene, true, latest.current.data);
      });
    });

    const observer = new ResizeObserver(() => (stretch ? game?.scale?.refresh() : game?.scale?.setZoom(zoom())));
    observer.observe(element);
    return () => {
      gone = true;
      observer.disconnect();
      game?.destroy(true);
    };
  }, [SceneClass]);

  return <div ref={holder} className={`stage ${stretch ? 'stage-stretch' : ''}`} role="img" aria-label={label} />;
}
