import { prepareImages, warmProjects } from '../core/sceneImages';
import React, { startTransition, useEffect, useRef, useState } from 'react';
import { projects } from '../data/projectsData';
import { createCinemaMotion } from '../components/cinemaMotion';
import { Cineforge } from '../components/Cineforge';
import { Genesis, createTransition } from '../components/Genesis';
import { Earth } from '../components/Earth';
import { PixelForge, createGallery } from '../components/PixelForge';
import { onScene, wakeScenes } from '../core/scroll';
import { projectAt, projectRegion, workStart } from '../core/timeline.mjs';

const [cinema, runner, wallpapers] = projects;

export function Projects() {
  const root = useRef(null);
  const screen = useRef(null);
  const world = useRef(null);
  const galleryRoot = useRef(null);
  const [active, setActive] = useState(false);
  const [ready, setReady] = useState(false);
  const [previewReady, setPreviewReady] = useState(false);

  useEffect(() => {
    let live = true;
    if (warmProjects) {
      // Commit the preview under the loader while the later packs transfer.
      // Avoid mounting a full film browser during the black hole approach.
      prepareImages('cineforge').then(() => {
        if (!live) return;
        startTransition(() => {
          setReady(true);
          setPreviewReady(true);
        });
      });
      return () => { live = false; };
    }

    // Mount the poster surfaces and the interactive preview on separate
    // approaches. Keep a direct link to Work fully populated.
    function prepareAhead(margin, mount) {
      const observer = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        prepareImages('cineforge').then(() => {
          if (live) startTransition(() => mount(true));
        });
      }, {rootMargin: margin + 'px 0px'});
      observer.observe(root.current);
      return observer;
    }
    const posters = prepareAhead(3200, setReady);
    const preview = prepareAhead(1600, setPreviewReady);
    return () => {
      live = false;
      posters.disconnect();
      preview.disconnect();
    };
  }, []);

  useEffect(() => {
    const element = root.current;
    const preview = screen.current;
    const game = world.current;
    const moveCamera = createCinemaMotion(preview, warmProjects);
    const transition = createTransition(game, preview);
    const forge = createGallery(galleryRoot.current, game, wakeScenes);
    let interactive, lastRegion, settleTimer, returnTimer;
    let prepareReturn = false;
    let settled = false;
    function settle() {
      settled = true;
      wakeScenes();
    }

    const unsubscribe = onScene(({ flight, distance, reduced, viewport, aspect, camera }) => {
      // After a full trip, restore the initial pose while Contact is
      // stationary. Skip this entirely if a link bypassed the projects.
      const atContact = !reduced && camera.exit >= .999;
      if (returnTimer && !atContact) {
        clearTimeout(returnTimer);
        returnTimer = undefined;
      }
      let region = projectRegion(distance, camera.t, lastRegion, reduced);
      if (prepareReturn && atContact) {
        region = 'flight';
        flight = 0;
        distance = -workStart;
      }
      prepareReturn = false;
      if (warmProjects && atContact && region === 'orbit' && !returnTimer) {
        returnTimer = setTimeout(() => {
          returnTimer = undefined;
          if (document.querySelector('.nav-veil')) return;
          prepareReturn = true;
          wakeScenes();
        }, 650);
      }
      if (region !== 'active' && region === lastRegion) return;
      lastRegion = region;

      const preparing = warmProjects && region === 'flight';
      const stage = projectAt(distance, reduced, settled, preparing);
      // Prepare hidden surfaces during a pause on the app. Retain them
      // when reversing from the forest until we leave the preview.
      clearTimeout(settleTimer);
      if (preparing || !stage.loadGallery) settled = false;
      else if (stage.renderGallery) settled = true;
      else settleTimer = setTimeout(settle, 350);
      moveCamera(flight, stage.cinema, reduced, stage.forest);
      const inactive = !reduced && distance < -.2;
      if (element.inert !== inactive) element.inert = inactive;
      if (interactive !== stage.interactive) {
        interactive = stage.interactive;
        setActive(interactive);
      }
      if (game.inert === stage.runnerActive) game.inert = !stage.runnerActive;
      element.classList.toggle('is-visible', stage.visible);
      // Once the runner fills the viewport, stop compositing the hidden
      // projector. Rebuild it during the run on the way back.
      element.classList.toggle('in-cinema', stage.inCinema || (warmProjects && stage.run < .75));
      element.classList.toggle('film-ended', !stage.inCinema && !preparing);
      element.classList.toggle('in-posters', preparing || stage.inPosters);

      const width = Math.round(viewport * aspect);
      transition(stage, reduced, width, viewport);
      forge.draw(stage, reduced, width, viewport, reduced ? 0 : camera.t);
    });
    return () => {
      clearTimeout(settleTimer);
      clearTimeout(returnTimer);
      unsubscribe();
      forge.dispose();
    };
  }, []);

  return <div ref={root} className="cinema">
    <div className="project-stage">
      <Cineforge screen={screen} project={cinema} active={active} ready={ready} previewReady={previewReady}/>
      <Genesis world={world} project={runner}/>
      <Earth gallery={galleryRoot}/>
      <PixelForge root={galleryRoot} project={wallpapers}/>
    </div>
  </div>;
}
