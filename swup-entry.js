import Swup from 'swup';
import SwupSlideTheme from '@swup/slide-theme';
import SwupHeadPlugin from '@swup/head-plugin';
import SwupBodyClassPlugin from '@swup/body-class-plugin';
import SwupA11yPlugin from '@swup/a11y-plugin';
window.TransitionLabCreateSwup = options => new Swup({
  ...options,
  plugins: [
    new SwupSlideTheme({ mainElement: options.containers[0] }),
    new SwupHeadPlugin({ awaitAssets: true, persistAssets: true }),
    new SwupBodyClassPlugin(),
    new SwupA11yPlugin({ headingSelector: ['.swup-transition-main h1', '.swup-transition-main h2'], respectReducedMotion: true })
  ]
});
