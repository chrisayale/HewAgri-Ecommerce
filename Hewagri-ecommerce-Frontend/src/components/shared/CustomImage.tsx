"use client";

import { images } from "@/data";
import Image, { StaticImageData } from "next/image";
import React, { useEffect, useState } from "react";

interface CustomImageProps {
  alt: string;
  src: StaticImageData | string | any;
  className?: string;
  width?: number;
  height?: number;
  [key: string]: any;
}

const CustomImage = ({
  src,
  alt,
  width,
  height,
  className,
  ...props
}: CustomImageProps) => {
  const [imgSrc, setImgSrc] = useState(src);
  useEffect(() => setImgSrc(src), [src]);

  // Photos du catalogue hébergées sur Wikimedia : chargées directement par le
  // navigateur. Via l'optimiseur Next, c'est notre serveur seul qui les
  // télécharge toutes d'un coup et Wikimedia répond 429 (Too Many Requests).
  const externeWikimedia = typeof imgSrc === "string" && /^https:\/\/upload\.wikimedia\.org\//i.test(imgSrc);

  const handleError = () => {
    setImgSrc(images.logos.logo2);
  };

  return (
    <Image
      className={className}
      src={imgSrc}
      width={width}
      height={height}
      alt={alt}
      onError={handleError}
      // Chargement différé par défaut : seules les images marquées priority
      // (ex. bannière) sont préchargées, plus toute la grille d'un coup.
      loading={props.priority ? undefined : "lazy"}
      unoptimized={externeWikimedia || props.unoptimized}
      {...props}
    />
  );
};

export default CustomImage;
