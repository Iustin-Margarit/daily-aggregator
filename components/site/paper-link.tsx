'use client';

import { useState } from 'react';
import NextLink from 'next/link';

/**
 * The paper's link. Next.js would ask the server for every page a link on screen leads to, about 35 requests for
 * one visit to the front page, whether or not they are pressed; the free plan's processor time went mostly there.
 * This one asks only when the reader is about to press: the mouse on it, a finger down, or the keyboard's focus.
 */
export default function PaperLink({ onPointerEnter, onTouchStart, onFocus, ...props }: Omit<React.ComponentProps<typeof NextLink>, 'prefetch'>) {
  const [wanted, setWanted] = useState(false);
  return (
    <NextLink
      {...props}
      prefetch={wanted ? null : false}
      onPointerEnter={(event) => {
        onPointerEnter?.(event);
        setWanted(true);
      }}
      onTouchStart={(event) => {
        onTouchStart?.(event);
        setWanted(true);
      }}
      onFocus={(event) => {
        onFocus?.(event);
        setWanted(true);
      }}
    />
  );
}
