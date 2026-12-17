import { useEffect, useRef } from 'react';
import { CANVAS, Game, Scale } from 'phaser';
import { P } from './pixel/palette.js';
import { HEIGHT, loadFont, WIDTH } from './scenes/kit.js';

/**
 * Runs one Phaser scene inside React. The picture is 320 by 180 and only grows in whole steps.
 * `onReady` gets the scene once it is drawn. Remount (change `key`) to start over.
 */
export default function PhaserStage({ scene: SceneClass, data, onReady, label }) {
  const holder = useRef(null);
  const latest = useRef(null);
  latest.current = { data, onReady };

  useEffect(() => {
    let game;
    let gone = false;
    const element = holder.current;
    const zoom = () => Math.max(1, Math.floor(Math.min(element.clientWidth / WIDTH, element.clientHeight / HEIGHT)));

    loadFont().then(() => {
      if (gone) return;
      game = new Game({
        type: CANVAS,
        parent: element,
        width: WIDTH,
        height: HEIGHT,
        pixelArt: true,
        banner: false,
        audio: { noAudio: true },
        input: { keyboard: false },
        backgroundColor: P.ink,
        scale: { mode: Scale.NONE, zoom: zoom() },
      });
      game.events.once('ready', () => {
        const scene = new SceneClass('main');
        scene.whenReady = () => !gone && latest.current.onReady?.(scene);
        game.scene.add('main', scene, true, latest.current.data);
      });
    });

    const observer = new ResizeObserver(() => game?.scale?.setZoom(zoom()));
    observer.observe(element);
    return () => {
      gone = true;
      observer.disconnect();
      game?.destroy(true);
    };
  }, [SceneClass]);

  return <div ref={holder} className="stage" role="img" aria-label={label} />;
}
