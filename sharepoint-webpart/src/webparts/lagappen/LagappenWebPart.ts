import { Version } from '@microsoft/sp-core-library';
import {
  type IPropertyPaneConfiguration,
  PropertyPaneChoiceGroup,
  PropertyPaneSlider,
  PropertyPaneTextField
} from '@microsoft/sp-property-pane';
import { BaseClientSideWebPart } from '@microsoft/sp-webpart-base';

import styles from './LagappenWebPart.module.scss';
import * as strings from 'LagappenWebPartStrings';

// Webbdelen visar den publicerade lagappen i en ram (iframe). Den innehåller ingen kopia av appen:
// allt som publiceras till adressen nedan syns direkt här, precis som i Teams-appen och i webbläsaren.
export const DEFAULT_URL = 'https://thh-hockey.github.io/team16-lagappen/#hem';

export type HeightMode = 'fill' | 'fixed';

export interface ILagappenWebPartProps {
  url: string;
  heightMode: HeightMode;
  height: number;
  bottomMargin: number;
}

const MIN_HEIGHT = 400;

export default class LagappenWebPart extends BaseClientSideWebPart<ILagappenWebPartProps> {
  private _frame: HTMLIFrameElement | undefined;
  private _src: string = '';
  private readonly _onResize = (): void => this._applyHeight();

  // Appen i ramen frågar vem som är inloggad, så att den kan logga in tyst med samma konto (SSO).
  // Bara kontots e-postadress skickas, och bara till ramen och appens egen adress – inga token.
  private readonly _onMessage = (e: MessageEvent): void => {
    const frame = this._frame;
    if (!frame || e.source !== frame.contentWindow) return;
    const data = e.data as { type?: string } | null;
    if (data?.type !== 'thh-team16:hello') return;
    const origin = new URL(this._src).origin;
    if (e.origin !== origin) return;
    const user = this.context.pageContext.user;
    frame.contentWindow?.postMessage({ type: 'thh-team16:host', loginHint: user.email || user.loginName }, origin);
  };

  protected onInit(): Promise<void> {
    window.addEventListener('resize', this._onResize);
    window.addEventListener('message', this._onMessage);
    return super.onInit();
  }

  public render(): void {
    const url = this._safeUrl(this.properties.url);
    if (!url) {
      this._frame = undefined;
      this._src = '';
      this.domElement.innerHTML = '';
      const msg = document.createElement('div');
      msg.className = styles.message;
      msg.textContent = strings.InvalidUrl;
      this.domElement.appendChild(msg);
      return;
    }

    // Ramen byggs bara om när adressen ändras, så att appen inte laddas om när höjden justeras.
    if (!this._frame || this._src !== url) {
      this.domElement.innerHTML = '';
      const wrap = document.createElement('div');
      wrap.className = styles.lagappen;
      const frame = document.createElement('iframe');
      frame.className = styles.frame;
      frame.src = url;
      frame.title = strings.FrameTitle;
      frame.setAttribute('allow', 'clipboard-write; fullscreen');
      frame.setAttribute('allowfullscreen', 'true');
      frame.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
      wrap.appendChild(frame);
      this.domElement.appendChild(wrap);
      this._frame = frame;
      this._src = url;
    }
    this._applyHeight();
    // Sidan kan fortfarande flytta sig när den ritas klart (sidhuvud, bilder) – räkna om en gång till.
    window.setTimeout(this._onResize, 500);
  }

  /** Bara https-adresser godtas. */
  private _safeUrl(value: string | undefined): string | undefined {
    try {
      const u = new URL((value || '').trim() || DEFAULT_URL);
      return u.protocol === 'https:' ? u.href : undefined;
    } catch {
      return undefined;
    }
  }

  private _applyHeight(): void {
    const frame = this._frame;
    if (!frame) return;
    let h: number;
    if (this.properties.heightMode === 'fixed') {
      h = this.properties.height || 1400;
    } else {
      // "Fyll fönstret": från ramens överkant ner till fönstrets nederkant, oavsett hur långt man rullat.
      const scroller = this._scrollParent(frame);
      const top = frame.getBoundingClientRect().top + (scroller ? scroller.scrollTop : window.scrollY);
      h = window.innerHeight - top - (this.properties.bottomMargin || 0);
    }
    frame.style.height = `${Math.max(MIN_HEIGHT, Math.round(h))}px`;
  }

  private _scrollParent(el: HTMLElement): HTMLElement | undefined {
    let p = el.parentElement;
    while (p && p !== document.body) {
      const oy = getComputedStyle(p).overflowY;
      if ((oy === 'auto' || oy === 'scroll') && p.scrollHeight > p.clientHeight) return p;
      p = p.parentElement;
    }
    return undefined;
  }

  protected onDispose(): void {
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('message', this._onMessage);
    super.onDispose();
  }

  protected get dataVersion(): Version {
    return Version.parse('1.0');
  }

  protected getPropertyPaneConfiguration(): IPropertyPaneConfiguration {
    const fixed = this.properties.heightMode === 'fixed';
    return {
      pages: [
        {
          header: { description: strings.PropertyPaneDescription },
          groups: [
            {
              groupName: strings.BasicGroupName,
              groupFields: [
                PropertyPaneTextField('url', {
                  label: strings.UrlFieldLabel,
                  description: strings.UrlFieldDescription,
                  onGetErrorMessage: (v: string) => (this._safeUrl(v) ? '' : strings.InvalidUrl)
                }),
                PropertyPaneChoiceGroup('heightMode', {
                  label: strings.HeightModeLabel,
                  options: [
                    { key: 'fill', text: strings.HeightModeFill },
                    { key: 'fixed', text: strings.HeightModeFixed }
                  ]
                }),
                fixed
                  ? PropertyPaneSlider('height', { label: strings.HeightLabel, min: MIN_HEIGHT, max: 4000, step: 50 })
                  : PropertyPaneSlider('bottomMargin', { label: strings.BottomMarginLabel, min: 0, max: 300, step: 4 })
              ]
            }
          ]
        }
      ]
    };
  }
}
