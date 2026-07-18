---
name: Aerospace Mission Control
colors:
  surface: '#0f1418'
  surface-dim: '#0f1418'
  surface-bright: '#343a3e'
  surface-container-lowest: '#0a0f12'
  surface-container-low: '#171c20'
  surface-container: '#1b2024'
  surface-container-high: '#252b2e'
  surface-container-highest: '#303539'
  on-surface: '#dee3e8'
  on-surface-variant: '#bdc8d1'
  inverse-surface: '#dee3e8'
  inverse-on-surface: '#2c3135'
  outline: '#87929a'
  outline-variant: '#3e484f'
  surface-tint: '#7bd0ff'
  primary: '#8ed5ff'
  on-primary: '#00354a'
  primary-container: '#38bdf8'
  on-primary-container: '#004965'
  inverse-primary: '#00668a'
  secondary: '#89ceff'
  on-secondary: '#00344d'
  secondary-container: '#00a2e6'
  on-secondary-container: '#00344e'
  tertiary: '#ffc176'
  on-tertiary: '#472a00'
  tertiary-container: '#f1a02b'
  on-tertiary-container: '#613b00'
  error: '#ffb4ab'
  on-error: '#690005'
  error-container: '#93000a'
  on-error-container: '#ffdad6'
  primary-fixed: '#c4e7ff'
  primary-fixed-dim: '#7bd0ff'
  on-primary-fixed: '#001e2c'
  on-primary-fixed-variant: '#004c69'
  secondary-fixed: '#c9e6ff'
  secondary-fixed-dim: '#89ceff'
  on-secondary-fixed: '#001e2f'
  on-secondary-fixed-variant: '#004c6e'
  tertiary-fixed: '#ffddb8'
  tertiary-fixed-dim: '#ffb960'
  on-tertiary-fixed: '#2a1700'
  on-tertiary-fixed-variant: '#653e00'
  background: '#0f1418'
  on-background: '#dee3e8'
  surface-variant: '#303539'
typography:
  display-lg:
    fontFamily: Montserrat
    fontSize: 48px
    fontWeight: '700'
    lineHeight: '1.2'
    letterSpacing: -0.02em
  headline-lg:
    fontFamily: Montserrat
    fontSize: 32px
    fontWeight: '700'
    lineHeight: '1.3'
  headline-md:
    fontFamily: Montserrat
    fontSize: 24px
    fontWeight: '600'
    lineHeight: '1.4'
  body-lg:
    fontFamily: Inter
    fontSize: 18px
    fontWeight: '400'
    lineHeight: '1.6'
  body-md:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: '400'
    lineHeight: '1.5'
  body-sm:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '400'
    lineHeight: '1.5'
  label-bold:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: '600'
    lineHeight: '1'
    letterSpacing: 0.05em
  mono-data:
    fontFamily: JetBrains Mono
    fontSize: 14px
    fontWeight: '500'
    lineHeight: '1.4'
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  base: 4px
  xs: 8px
  sm: 12px
  md: 16px
  lg: 24px
  xl: 32px
  gutter: 24px
  margin: 32px
  sidebar_width_expanded: 260px
  sidebar_width_collapsed: 72px
---

## Brand & Style
The design system is engineered for high-stakes aerospace monitoring and mission control. The brand personality is clinical, authoritative, and precise, evoking the feeling of a cutting-edge command center. It prioritizes data density without sacrificing legibility, ensuring operators can make split-second decisions under pressure.

The visual style is a refined **Glassmorphism** grounded in a **Corporate/Modern** framework. It utilizes deep space-inspired backgrounds with translucent, frosted overlays to create a sense of depth and sophisticated layering. The aesthetic avoids decorative flourishes in favor of a "precision-engineered" functionalist approach, where every line and blur serves to organize complex information.

## Colors
The palette is optimized for low-light environments typical of mission control rooms. 
- **Primary (#38BDF8):** Used for critical interactive elements, progress indicators, and active states.
- **Background (#081B33):** A deep, dark blue that provides high contrast for white text while reducing eye strain.
- **Semantic Colors:** Success, Warning, and Danger colors follow standard aerospace conventions for immediate status recognition.
- **Surfaces:** UI containers use translucent variations of the background color with a backdrop blur (12px to 20px) to maintain hierarchy over telemetry maps or data visualizations.

## Typography
Typography is split between **Montserrat** for structural headlines and **Inter** for data-heavy content. 
- **Headlines:** Set in Bold Montserrat to provide clear section anchoring.
- **Body:** Inter is used for its exceptional legibility in small sizes and high-density tables.
- **Data Display:** For coordinates, timestamps, and telemetry, a monospaced font (JetBrains Mono) is recommended to prevent character jumping during real-time updates.
- **Case:** Use ALL CAPS for labels and secondary headers to reinforce the technical, military-grade aesthetic.

## Layout & Spacing
This is a **Desktop-first** design system utilizing a strict **12-column fluid grid**. 
- **Grid:** 24px gutters provide breathing room between complex data widgets.
- **Side Navigation:** A persistent vertical sidebar that can collapse to 72px (icons only) or expand to 260px (icons + labels).
- **Margins:** Global page padding is set to 32px to ensure content does not feel cramped against the screen edges.
- **Consistency:** All components should align to a 4px baseline grid to maintain the "precision-engineered" feel.

## Elevation & Depth
Depth is achieved through layering rather than traditional drop shadows.
- **Base Layer:** The primary dark background (#081B33).
- **Surface Layer:** Glass panels with 16px blur and a subtle white/10 border. 
- **Active Layer:** Elements that are being hovered or focused receive a primary/20 border glow and a slight increase in background opacity.
- **Shadows:** Use extremely soft, large-radius ambient shadows (32px blur, 10% opacity) only to separate high-priority modals from the main dashboard.

## Shapes
The shape language balances modern aesthetics with functional containment. A consistent **16px radius (rounded-lg)** is used for all primary dashboard cards and glass containers. Smaller components like buttons and input fields should use a **8px radius (rounded-md)** to maintain a cohesive but distinct identity.

## Components
- **Buttons:** Primary buttons use a solid #38BDF8 fill with dark text. Secondary buttons are "ghost" style with a thin cyan border and no fill until hover.
- **Glass Cards:** The standard container for all widgets. Must include a `1px` stroke (white/10) and a `backdrop-filter: blur(16px)`.
- **Inputs:** Darker than the card background with a 1px border. On focus, the border transitions to Primary #38BDF8 with a subtle outer glow.
- **Status Chips:** Small, high-contrast pills with icons. Use the semantic colors (Success/Warning/Danger) for background fills at 20% opacity with solid text color.
- **Telemetry Tables:** Tight row heights (40px), no vertical borders, and a subtle highlight on row hover. Use monospaced fonts for numerical values.
- **Sidebar Items:** Clear, legible icons with 24px bounding boxes. Active state indicated by a vertical 4px bar on the left edge in Primary #38BDF8.