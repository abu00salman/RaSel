# RaSel design system

Source tokens in src/style.css, thread components in src/chat.css. Blue #007AFF and ocean #0066FF anchor primary actions and outgoing bubbles. Sky #42B4FF signals focus. Soft #EAF4FF and ice #F7FAFF separate surfaces. Navy #081526 and midnight #090F1A anchor text and dark surfaces. Green #30D158 indicates enabled switches. Theme-specific text and accent colors override tokens on dark backgrounds.

System type uses rem units, Arabic fallback and logical inline spacing. Controls target 44 CSS pixels. The spacing scale favors 4, 8, 12, 16, 20 and 24 pixels. Cards, dialogs and bubbles have rounded corners. Press states use a short transform, glass uses a bounded backdrop blur and reduced-transparency requests select solid panels. Reduced motion disables transitions. Platform support for accessibility media queries varies. No native Apple Liquid Glass yet.

Edit public/logo.svg and public/bay.svg, then run npm run icons. The W bubble follows the original visual brief. The generator derives mobile.svg, 24 PNG sizes, tinted, transparent and dark SVG/PNG variants, maskable icon, Apple universal icon, Android densities and launch assets. Dark and tinted variants are design exports, not automatic native icon switching. Interface icons use Lucide. Screen readers, very large font sizes and physical screen cutouts still need device testing.
