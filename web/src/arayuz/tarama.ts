/**
 * Tek tuş (switch) tarama: seçenekler sırayla, ayarlanan hızda kendiliğinden vurgulanır; çocuk tek bir tuşa
 * (Boşluk/Enter; switch arayüzlerinin çoğu bunlardan birini gönderir) basarak vurgulananı seçer.
 *
 * Etkinlikte 3D nesneler ve kaplar taranır (adım sağlayıcısı); diğer ekranlarda görünür butonlar.
 * Açık bir pencere (role=dialog) varsa yalnız onun butonları taranır.
 */
import { konus } from '../ses/ses';
import { profilAl, profilDinle } from './profil';

/** Etkinlik ekranının tarama adımı. false dönerse (ör. etkinlik bitti) sıra DOM butonlarına geçer. */
type Saglayici = () => boolean;
let saglayici: Saglayici | null = null;
let zamanlayici: number | undefined;
let odakli: HTMLElement | null = null;
let calisiyor = false;
const YEREL = 'aea.tarama';

export function taramaAcikMi(): boolean {
  return profilAl().girdi === 'tarama' || localStorage.getItem(YEREL) === '1';
}

/** Girişsiz cihazda (öğretmen gösterimi, ev) tarama aç/kapat. */
export function yerelTaramaAyarla(acik: boolean) {
  localStorage.setItem(YEREL, acik ? '1' : '0');
  yenile();
}

export function taramaSaglayici(s: Saglayici | null) {
  saglayici = s;
  if (s) odakTemizle();
  zamanla();
}

function odakTemizle() {
  odakli?.classList.remove('tarama-odak');
  odakli = null;
}

function gorunur(el: HTMLElement): boolean {
  if (el.closest('[aria-hidden="true"], [inert], .tarama-disi')) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
}

function adayButonlar(): HTMLElement[] {
  const pencere = document.querySelector<HTMLElement>('[role="dialog"]');
  const kok = pencere ?? document.getElementById('root') ?? document.body;
  return Array.from(kok.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], [data-tarama]')).filter(gorunur);
}

function domAdim() {
  const liste = adayButonlar();
  if (liste.length === 0) return odakTemizle();
  const i = odakli ? liste.indexOf(odakli) : -1;
  const yeni = liste[(i + 1) % liste.length];
  odakTemizle();
  odakli = yeni;
  yeni.classList.add('tarama-odak');
  yeni.focus({ preventScroll: false });
  // Kendi odak sesini okuyan öğeler (etkinlik kartları) için ikinci kez okuma.
  if (!yeni.hasAttribute('data-kendi-okur')) {
    // Emoji okunmaz; ses kaydı da aynı metinle eşleşsin.
    const ad = (yeni.getAttribute('aria-label') ?? yeni.textContent ?? '')
      .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (ad) konus(ad);
  }
}

/** Tarama yalnız çocuk ekranlarında: öğretmen paneli ve ölçüm sayfası fare/klavyeyle kullanılır. */
const cocukEkrani = () => !/^#\/(panel|olcum)/.test(location.hash);

function adim() {
  if (!cocukEkrani()) return odakTemizle();
  if (saglayici && saglayici()) {
    // Etkinlikte DOM butonu odakta kalmasın: Boşluk yanlışlıkla "eve dön"e basmasın.
    if (document.activeElement instanceof HTMLElement && document.activeElement !== document.body) document.activeElement.blur();
    odakTemizle();
    return;
  }
  domAdim();
}

function zamanla() {
  window.clearInterval(zamanlayici);
  zamanlayici = undefined;
  if (!calisiyor) return;
  zamanlayici = window.setInterval(adim, profilAl().tarama_ms);
}

function tus(e: KeyboardEvent) {
  if ((e.key !== ' ' && e.key !== 'Enter') || !cocukEkrani()) return;
  if (e.repeat) {
    e.preventDefault();
    return;
  }
  // Etkinlik (3D) taranıyorsa tuşu etkinliğin klavye denetimi işler; DOM taranıyorsa vurgulananı tıkla.
  const etkinlikte = saglayici !== null && odakli === null;
  if (!etkinlikte && odakli && document.contains(odakli)) {
    e.preventDefault();
    e.stopImmediatePropagation();
    const el = odakli;
    odakTemizle();
    el.click();
  }
  // Seçimden sonra çocuk yeni durumu bir tam süre görsün.
  zamanla();
}

/** Uygulama açılışında bir kez çağrılır; profil değişince kendini açar/kapatır. */
export function taramayiBaslat() {
  profilDinle(yenile);
  window.addEventListener('keydown', tus, true);
  yenile();
}

function yenile() {
  const acik = taramaAcikMi();
  if (acik === calisiyor) return zamanla();
  calisiyor = acik;
  document.documentElement.classList.toggle('tarama-modu', acik);
  if (!acik) odakTemizle();
  zamanla();
}
