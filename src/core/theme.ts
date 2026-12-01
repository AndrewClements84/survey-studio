import type { Theme } from './schema';
export const defaultTheme: Theme = {
  primary:'#6554d9', background:'#f3f2fa', surface:'#ffffff', text:'#252344', muted:'#69667d',
  border:'#dedcea', onPrimary:'#ffffff', selected:'#efedff', error:'#b42338', focus:'#6554d9',
  radius:20, motion:'fade', swatches:[{ name:'Iris', value:'#6554d9' },{ name:'Mint', value:'#b8f2d8' },{ name:'Ink', value:'#252344' }],
};
export function themeVariables(theme: Theme): Record<string, string> {
  return Object.fromEntries(Object.entries(theme).filter(([k]) => !['swatches','motion'].includes(k)).map(([key, value]) => [`--ss-${key}`, key === 'radius' ? `${value}px` : String(value)]));
}
export function contrastRatio(a: string, b: string): number {
  const luminance = (hex: string) => {
    const rgb = [1,3,5].map(i => parseInt(hex.slice(i,i+2),16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
    return .2126 * rgb[0] + .7152 * rgb[1] + .0722 * rgb[2];
  };
  const [light, dark] = [luminance(a),luminance(b)].sort((x,y) => y-x);
  return (light + .05) / (dark + .05);
}
