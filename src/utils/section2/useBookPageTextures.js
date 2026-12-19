import { useEffect, useRef, useState } from 'react';
import { SRGBColorSpace, TextureLoader } from 'three';

import { useBookStore } from '../store';

export function loadArtwork(loader, url) {
  let complete;
  const ready = new Promise(resolve => { complete = resolve; });
  const texture = loader.load(url, () => complete(true), undefined, () => complete(false));
  texture.colorSpace = SRGBColorSpace;
  texture.userData.ready = ready;
  return texture;
}

export function useBookPageTextures(pages, selected, firstSpread, currentPage, lineArt) {
  const session = useRef(null);
  const [maps, setMaps] = useState(null);

  useEffect(() => {
    if (!selected) return;
    const loader = new TextureLoader();
    const textures = Array(pages.length).fill(null);
    textures[0] = firstSpread;
    const request = index => {
      if (index < 1 || index >= pages.length || textures[index]) return;
      textures[index] = loadArtwork(loader, pages[index].pageMap);
      setMaps(textures.slice());
    };
    session.current = { request, textures };
    setMaps(textures.slice());
    return () => {
      session.current = null;
      textures.slice(1).forEach(texture => texture?.dispose());
      setMaps(null);
    };
  }, [pages, selected, firstSpread]);

  useEffect(() => {
    if (!selected || !session.current) return;
    const { request, textures } = session.current;
    // Keep the visible spread and its neighbours ahead of background work.
    for (const index of [currentPage - 1, currentPage - 2, currentPage, currentPage + 1]) request(index);

    const visible = [textures[Math.max(0, currentPage - 1)], textures[currentPage - 2]];
    if (currentPage < 2) visible.push(lineArt);
    let active = true;
    const show = artworkNotice => useBookStore.setState({ artworkNotice });
    const timer = setTimeout(() => show('Loading artwork…'), 450);
    Promise.all(visible.filter(Boolean).map(t => t.userData.ready)).then(results => {
      clearTimeout(timer);
      if (active && results.includes(false)) show('Artwork unavailable');
      else if (active && useBookStore.getState().artworkNotice) show('');
    });
    return () => {
      active = false;
      clearTimeout(timer);
      if (useBookStore.getState().artworkNotice) show('');
    };
  }, [currentPage, selected, pages, firstSpread, lineArt]);
  return selected ? maps : null;
}
