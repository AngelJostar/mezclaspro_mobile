import React from 'react';
import { Image, Platform, StyleSheet } from 'react-native';

export const brand = { ink: '#102939', muted: '#4B6065', paper: '#F6F6F2', surface: '#FFFFFF', line: '#DFE4DE', teal: '#136559', lime: '#D7F471' };
export const brandFont = Platform.OS === 'web' ? 'Arial' : Platform.OS === 'android' ? 'sans-serif' : 'System';

export function BrandLogo({ width = 150 }: { width?: number }) {
  return <Image accessibilityLabel="PROMESA · Prodifem Mezclas Estériles" source={require('../assets/promesa-brand.webp')} resizeMode="contain" style={{ width, maxWidth: '100%', height: width * 0.206 }} />;
}

/** Keep the functional layouts while sharing the public PROMESA brand palette. */
export function brandStyles<T extends StyleSheet.NamedStyles<T>>(styles: T): T {
  const palette: Record<string, string> = {
    '#008c3a': brand.teal, '#008d61': brand.teal, '#00832c': brand.teal, '#007b2b': brand.teal,
    '#009b8e': brand.teal, '#009f92': brand.teal, '#00a394': brand.teal, '#009e92': brand.teal,
    '#fbfdfc': brand.paper, '#f7faf8': brand.paper, '#f5faf7': brand.paper, '#f6faf7': brand.paper, '#f3f6fa': brand.paper, '#f8fbf9': brand.paper,
    '#263373': brand.ink, '#273473': brand.ink, '#293779': brand.ink, '#222e76': brand.ink,
    '#303e7c': brand.ink, '#21316e': brand.ink, '#283377': brand.ink,
  };
  for (const style of Object.values(styles) as Record<string, unknown>[]) {
    if ('fontSize' in style && !('fontFamily' in style)) style.fontFamily = brandFont;
    for (const key of Object.keys(style)) {
      const value = style[key];
      if (typeof value === 'string' && palette[value.toLowerCase()]) style[key] = palette[value.toLowerCase()];
    }
  }
  return StyleSheet.create(styles);
}
