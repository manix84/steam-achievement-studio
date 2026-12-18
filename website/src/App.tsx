import libraryDark from '../../public/Screenshot 2026-12-18 at 16.25.03.png';
import commitDark from '../../public/Screenshot 2026-12-18 at 16.26.25.png';
import gameDark from '../../public/Screenshot 2026-12-18 at 16.26.29.png';
import aboutDark from '../../public/Screenshot 2026-12-18 at 16.26.47.png';
import libraryLight from '../../public/Screenshot 2026-12-18 at 16.27.22.png';
import gameLight from '../../public/Screenshot 2026-12-18 at 16.30.11.png';
import commitLight from '../../public/Screenshot 2026-12-18 at 16.31.07.png';
import aboutLight from '../../public/Screenshot 2026-12-18 at 16.33.55.png';
import appIcon from '../../src/main/assets/app-icon.png';

export function App() {
  return (
    <>
      <header className={'site-header'}>
        <div className={'shell header-inner'}>
          <a className={'brand'} href={'./'}>
            <img src={appIcon} width={44} height={44} alt={''} />
            <span>Steam Achievement Studio</span>
          </a>
          <nav aria-label={'Main navigation'}>
            <a href={'#features'}>Features</a>
            <a href={'#screenshots'}>Screenshots</a>
            <a className={'nav-download'} href={'#download'}>
              Download
            </a>
          </nav>
        </div>
      </header>
      <main>
        <section className={'shell hero'} aria-labelledby={'hero-title'}>
          <div className={'hero-copy'}>
            <h1 id={'hero-title'}>
              Steam achievements.
              <br />
              <em>All in one place.</em>
            </h1>
            <p>
              Browse your library, see what’s left to unlock, and review changes before committing
              them to Steam.
            </p>
            <div className={'actions'}>
              <a className={'button primary'} href={'#download'}>
                Download SAS <span aria-hidden={'true'}>↓</span>
              </a>
              <a
                className={'button outline'}
                href={'https://github.com/manix84/steam-achievement-studio'}
              >
                View source <span aria-hidden={'true'}>↗</span>
              </a>
            </div>
            <p className={'hero-platforms'}>Windows · macOS · Linux</p>
          </div>
          <figure className={'hero-screen'}>
            <img
              src={gameDark}
              width={1550}
              height={1262}
              fetchPriority={'high'}
              alt={
                'Steam Achievement Studio showing Meltopia achievements, rarity and staged edits'
              }
            />
          </figure>
        </section>
        <section id={'features'} className={'section shell'}>
          <h2>From library to last unlock</h2>
          <div className={'features'}>
            <article>
              <h3>Find what’s left</h3>
              <p>
                Browse installed and previously played games. Sort by completion to see what’s
                closest to finished, and compare achievement rarity and progress.
              </p>
            </article>
            <article>
              <h3>Review edits before committing</h3>
              <p>
                On supported macOS systems, stage locks, unlocks and eligible stat changes. SAS
                backs up the original values and checks Steam’s response after committing.
              </p>
            </article>
            <article>
              <h3>Keep a local snapshot</h3>
              <p>
                Browse saved achievement data offline. Online mode adds artwork and global rarity.
                An optional Steam Web API key can fill gaps in your library and counts.
              </p>
            </article>
          </div>
        </section>
        <section id={'screenshots'} className={'section shell'}>
          <h2>A closer look</h2>
          <div className={'gallery'}>
            <figure>
              <a href={libraryDark}>
                <picture>
                  <source media={'(prefers-color-scheme: light)'} srcSet={libraryLight} />
                  <img
                    loading={'lazy'}
                    src={libraryDark}
                    alt={'Searchable Steam library with artwork and completion counts'}
                  />
                </picture>
              </a>
              <figcaption>Library and completion counts</figcaption>
            </figure>
            <figure>
              <a href={gameLight}>
                <img
                  loading={'lazy'}
                  src={gameLight}
                  alt={
                    'Achievement details in light mode with progress, rarity, locks and an inline slider'
                  }
                />
              </a>
              <figcaption>Progress and pending changes</figcaption>
            </figure>
            <figure>
              <a href={commitDark}>
                <picture>
                  <source media={'(prefers-color-scheme: light)'} srcSet={commitLight} />
                  <img
                    loading={'lazy'}
                    src={commitDark}
                    alt={'Confirmation dialog listing changes before committing to Steam'}
                  />
                </picture>
              </a>
              <figcaption>Reviewing a commit</figcaption>
            </figure>
            <figure>
              <a href={aboutDark}>
                <picture>
                  <source media={'(prefers-color-scheme: light)'} srcSet={aboutLight} />
                  <img
                    loading={'lazy'}
                    src={aboutDark}
                    alt={'The About page in the Preferences window'}
                  />
                </picture>
              </a>
              <figcaption>Preferences and appearance</figcaption>
            </figure>
          </div>
        </section>
        <section id={'download'} className={'section shell download'}>
          <div className={'download-heading'}>
            <h2>Download Steam Achievement Studio</h2>
            <a href={'https://github.com/manix84/steam-achievement-studio/releases'}>
              All releases <span aria-hidden={'true'}>↗</span>
            </a>
          </div>
          <div className={'downloads'}>
            <article>
              <h3>Windows</h3>
              <p>64-bit installer</p>
              <a
                className={'button outline'}
                href={
                  'https://github.com/manix84/steam-achievement-studio/releases/latest/download/steam-achievement-studio-win-x64.exe'
                }
              >
                Download .exe
              </a>
            </article>
            <article>
              <h3>macOS</h3>
              <p>Disk image</p>
              <div className={'mac-links'}>
                <a
                  className={'button outline'}
                  href={
                    'https://github.com/manix84/steam-achievement-studio/releases/latest/download/steam-achievement-studio-mac-arm64.dmg'
                  }
                >
                  Apple silicon
                </a>
                <a
                  className={'button outline'}
                  href={
                    'https://github.com/manix84/steam-achievement-studio/releases/latest/download/steam-achievement-studio-mac-x64.dmg'
                  }
                >
                  Intel
                </a>
              </div>
            </article>
            <article>
              <h3>Linux</h3>
              <p>64-bit portable application</p>
              <a
                className={'button outline'}
                href={
                  'https://github.com/manix84/steam-achievement-studio/releases/latest/download/steam-achievement-studio-linux-x86_64.AppImage'
                }
              >
                Download AppImage
              </a>
            </article>
          </div>
          <p className={'download-note'}>
            Native Steam editing is currently available on macOS. See the
            <a href={'https://github.com/manix84/steam-achievement-studio/releases/latest'}>
              release notes
            </a>
            for platform details.
          </p>
        </section>
      </main>
      <footer className={'site-footer'}>
        <div className={'shell'}>
          <span>
            Built by <a href={'https://github.com/manix84'}>Rob Taylor</a> · MIT licence
          </span>
          <span>Independent project. Unaffiliated with Valve.</span>
        </div>
      </footer>
    </>
  );
}
