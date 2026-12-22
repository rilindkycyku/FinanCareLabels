import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Badge, Button, Col, Form, Modal, Row, Spinner, Table } from "react-bootstrap";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowLeft, faArrowRight, faArrowsRotate, faCheck, faClockRotateLeft, faEraser, faDownload, faFileExcel, faFilePdf, faFolderOpen, faPen, faPenToSquare, faPlus, faRotateLeft, faTableColumns, faTags, faTrash, faXmark } from "@fortawesome/free-solid-svg-icons";
import PdfPamja, { PdfKanvasi } from "./components/PdfPamja";
import LidhKolonat from "./components/LidhKolonat";
import { FUSHAT, bashkoExcelat, celesiIHartes, lexoExcelin, meNdryshime, shablloniISugjeruar, shkronjaEKolones } from "./lib/excel";
import { dritarjaERreshtave, pozitatERreshtave } from "./lib/dritarjaETabeles";
import { opsionetEOrigjines } from "./lib/qmimore/origjina";
import { eshteDesktop, lexoProduktet, listaEShablloneve, ruajProduktet } from "./lib/ruajtja";
import { PRINTERI_I_SHFLETUESIT, fshiExcelin, lexoExcelatERuajtur, ruajExcelat } from "./lib/shfletuesi";
import { kalibrimiI } from "./lib/kalibrimi";
import { dataShqip, gjurmetEPunes, indeksoHistorikun, lexoHistorikun, regjistroPunen } from "./lib/historiku";
import { normalizoShabllonin, pergatitImazhet, pershkrimiLetres, rrjetaEShabllonit, shablloniKaZbritje, shablloniTermik } from "./lib/qmimore/shablloniQmimores";
import { KATEGORITE_E_SHABLLONEVE, SHABLLONET_E_GATSHME, nenkategoriteE } from "./lib/qmimore/shabllonetEGatshme";
import { emriShtetit, flamuriSiDataUrl, flamuriSiPng, ngarkoFlamujt } from "./lib/qmimore/origjina";
import { flamuriPngBardhEZi, shablloniBardhEZi } from "./lib/qmimore/bardhEZi";
import { fletaEParazgjedhur, ngarkoFontetEQmimores, planiFletes, vizatoQmimoren, ndajSipasRastit } from "./lib/qmimore/qmimorjaPdf";

const TE_MIAT = "temiat";

// Termikët (80/58 mm) mbeten te FinanCare-i: këtu printohet vetëm në A4 nga printeri i Windows-it.
const GATI = SHABLLONET_E_GATSHME.filter((g) => !shablloniTermik(g.shablloni));
// "Automatik me shabllone": çelësi i zgjedhjes dhe shabllonet e parazgjedhura për çdo rast.
const AUTO_SH = "auto:shabllone";
const AUTO_PARAZGJEDHJE = { klasike: "gati:raft585", zbritje: "gati:zbritjeRaft", shumice: "gati:shumice" };
const SHABLLONET_GATI = Object.fromEntries(
  GATI.map((g) => [`gati:${g.celesi}`, { emri: g.emri, pershkrimi: g.pershkrimi, shablloni: g.shablloni, kategoria: g.kategoria, nenkategoria: g.nenkategoria }])
);

const perdorFushen = (sh, fusha) => sh.elementet.some((el) => new RegExp(`\\{${fusha}\\}`).test(el.teksti || ""));
const dataESotme = () => new Date().toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });

const NGJYRAT_E_SKICES = { qmimi: "#0f172a", barkod: "#475569", qr: "#475569", vule: "#e62429", shigjete: "#e62429", flamur: "#f59e0b", imazh: "#8b5cf6" };
const SkicaShabllonit = ({ shablloni }) => {
  const shkalla = Math.min(42 / shablloni.w, 40 / shablloni.h);
  return (
    <div className="ql-skica" style={{ width: shablloni.w * shkalla, height: shablloni.h * shkalla, margin: `0 ${(42 - shablloni.w * shkalla) / 2}px`, background: shablloni.sfondi || "#fff" }}>
      {shablloni.elementet.map((el, i) => (
        <span
          key={i}
          style={{
            left: el.x * shkalla,
            top: el.y * shkalla,
            width: Math.max(1, el.w * shkalla),
            height: Math.max(1, el.h * shkalla),
            borderRadius: el.lloji === "elips" || el.lloji === "vule" ? "50%" : 1,
            background: el.mbushja || el.sfondi || NGJYRAT_E_SKICES[el.lloji] || "#94a3b8",
            opacity: el.lloji === "qmimi" ? 0.85 : 0.55,
          }}
        />
      ))}
    </div>
  );
};

const euro = (v) => (v == null ? "-" : `${Number(v).toFixed(2)}€`);

// Fusha e redaktimit te tabela: ruan tekstin siç shkruhet ("1," / bosh), produkti rillogaritet nga ai.
// Opsion që ndizet/fiket si chip i vogël (te Opsionet), me ✓ kur është i ndezur.
const CelesiOpsionit = ({ emri, shpjegimi, ndezur, ndrysho }) => (
  <button type="button" role="switch" aria-checked={Boolean(ndezur)} title={shpjegimi} className={`ql-chip ql-chip--vogel lb-op-celesi${ndezur ? " aktiv" : ""}`} onClick={() => ndrysho(!ndezur)}>
    <span className="lb-op-shenja" aria-hidden="true">{ndezur ? "✓" : ""}</span>
    {emri}
  </button>
);

const Qeliza = ({ vlera, onNdrysho, numer = false, gjeresia, ...tjera }) => (
  <Form.Control
    size="sm"
    className="lb-qeliza"
    style={gjeresia ? { width: gjeresia } : undefined}
    inputMode={numer ? "decimal" : undefined}
    value={vlera ?? ""}
    onChange={(e) => onNdrysho(e.target.value)}
    {...tjera}
  />
);
const teksti = (v) => (v == null ? "" : String(v));

// Vlera bosh të qëndrueshme (jo objekt i ri në çdo render - përndryshe useMemo/useEffect rillogariten pa fund).
const BOSH = Object.freeze({});
const LISTE_BOSH = Object.freeze([]);

// Produktet e një flete me ndryshimet e bëra këtu: rreshtat e Excel-it të fshirë ({ fshire: true }) s'shfaqen
// (rikthehen me "Rikthe si në Excel"), të shtuarit dalin në fund.
const ndertoProduktet = (fleta, ndryshimetEFletes, teShtuaratEFletes) => {
  const ngaExceli = (fleta?.produktet || []).filter((p) => !ndryshimetEFletes[p.nr]?.fshire).map((p) => meNdryshime(p, ndryshimetEFletes[p.nr]));
  const shtuar = teShtuaratEFletes.map((nr) => meNdryshime({ nr, iShtuar: true, name: "", code: "", barcode: "", price: null }, ndryshimetEFletes[nr] || {}));
  return [...ngaExceli, ...shtuar];
};
// Kopjet: fusha "Kopje" e rreshtit, ndryshe kolona "Kopje" e Excel-it, ndryshe 1.
const kopjaNga = (kopjetEFletes, p, maks) => {
  const v = parseInt(kopjetEFletes[p.nr], 10);
  return Number.isFinite(v) && v > 0 ? Math.min(v, maks) : p.kopje || 1;
};
const SET_BOSH = new Set();
// Fleta pa Excel: produktet e shtuara direkt te programi (ruhen te produktet.json).
const TE_MIAT_PRODUKTET = "Produktet e mia";
const HAPESIRAT = [0, 0.8, 1, 2, 3, 5];
const MAKS_KOPJE = 99;
// Marginat e fletës (mm nga skaji); 0 = deri në skaj, si te tagsprinter.com.
// Margjina minimale nga skaji (mm); rrjeta vihet në mes, ndaj margjina reale del shpesh më e madhe.
const MARGJINAT = [0, 1, 2, 3, 4, 5, 6, 8];
// Hapat e magjistarit të printimit: [emri, përshkrimi].
const HAPAT = [
  ["Produktet", "Excel-i, fleta dhe kopjet"],
  ["Dizajni", "Shablloni i etiketës"],
  ["Opsionet", "Çmimi, letra, hapësirat"],
  ["Printimi", "Kontrolli dhe PDF-ja"],
];

export default function Printimi({ cilesimet, ndryshoCilesimet, mesazh, hapEditorin, excelILeshuar = null }) {
  const [excel, setExcel] = useState(null); // { fletet } | null
  const [poLexohet, setPoLexohet] = useState(false);
  const [gabimiExcel, setGabimiExcel] = useState("");
  const [fletaAktive, setFletaAktive] = useState("");
  // Rreshtat e hequr nga printimi, sipas fletës: { "<fleta>": Set(nr) }
  const [teHequrat, setTeHequrat] = useState({});
  const [kerkimi, setKerkimi] = useState("");
  // Editori te tabela - vetëm në program, Excel-i s'preket. Sipas fletës:
  // ndryshimet { "<fleta>": { <nr>: { name, code, barcode, qmimi, qmimiRi, origjina } } }, teShtuarat { "<fleta>": [nr...] }
  const [redaktim, setRedaktim] = useState(false);
  const [ndryshimet, setNdryshimet] = useState({});
  const [teShtuarat, setTeShtuarat] = useState({});
  // Kopjet për printim sipas fletës: { "<fleta>": { <nr>: "3" } } - teksti i fushës, ruhet me produktet.
  const [kopjet, setKopjet] = useState({});

  const [shabllonetEMia, setShabllonetEMia] = useState({});
  const [fontet, setFontet] = useState(undefined);
  const [flamujt, setFlamujt] = useState({});
  const [flamujtPng, setFlamujtPng] = useState({});
  const [flamujtBZ, setFlamujtBZ] = useState({}); // flamujt për printerin bardh e zi
  // Flamujt e tabelës si data URL - një herë për shtet, jo në çdo rresht në çdo vizatim.
  const flamujtUrl = useMemo(() => Object.fromEntries(Object.entries(flamujt).map(([k, svg]) => [k, svg ? flamuriSiDataUrl(svg) : ""])), [flamujt]);
  const [data, setData] = useState(dataESotme);
  const [parapamja, setParapamja] = useState(null);
  const [fletaEPare, setFletaEPare] = useState(null); // PDF me fletën e parë (hapi i printimit)
  const [pdf, setPdf] = useState(null);
  const [poGjenerohet, setPoGjenerohet] = useState(false);
  const [tabi, setTabi] = useState("");
  const [nenTabi, setNenTabi] = useState("");
  const [hapi, setHapi] = useState(0);

  // Në shfletues (ueb / celular) s'ka shteg skedari: Excel-at zgjidhen ose lëshohen, bajtet mbahen në IndexedDB.
  const [webExcelat, setWebExcelat] = useState(LISTE_BOSH); // [{ emri, bajtet, koha }]
  const webExcelatRef = useRef(webExcelat);
  webExcelatRef.current = webExcelat;
  // Disa Excel-a njëherësh: desktopi i mban shtigjet te cilësimet (skedariExcel = i pari, për versionet e vjetra).
  const skedaretDesktop = useMemo(
    () => (cilesimet.skedaretExcel?.length ? cilesimet.skedaretExcel : cilesimet.skedariExcel ? [cilesimet.skedariExcel] : LISTE_BOSH),
    [cilesimet.skedaretExcel, cilesimet.skedariExcel]
  );
  const skedaret = useMemo(() => (eshteDesktop ? skedaretDesktop : webExcelat.map((x) => x.emri)), [skedaretDesktop, webExcelat]);
  const skedaretRef = useRef(skedaret);
  skedaretRef.current = skedaret;
  const skedari = skedaret[0] || "";
  const emriISkedarit = (s) => String(s || "").split(/[\\/]/).pop();
  const emriSkedarit = skedaret.map(emriISkedarit).join(", ");
  const celesiSkedareve = eshteDesktop ? skedaret.join("\n") : webExcelat.map((x) => `${x.emri}|${x.koha}`).join("\n");
  const vendosSkedaret = (lista) => ndryshoCilesimet({ skedaretExcel: lista, skedariExcel: lista[0] || "" });
  const inputiExcel = useRef(null);
  const shtoNeWeb = useRef(false);
  // Lidhjet e kolonave të ruajtura me dorë ("Lidh kolonat"), për Excel-at që s'janë shablloni ynë.
  const hartat = cilesimet.hartatEKolonave || BOSH;
  const hartatRef = useRef(hartat);
  hartatRef.current = hartat;
  const [lidhja, setLidhja] = useState(null); // fleta që po lidhet

  /* ---------- Excel-i ---------- */

  const bajtetEFundit = useRef(LISTE_BOSH); // përmbajtja e lexuar së fundi, për të mos e rilexuar kot
  const lexoSkedaret = useCallback(async ({ heshtur = false, vetemNdryshimet = false } = {}) => {
    const lista = eshteDesktop ? skedaretRef.current.map((emri) => ({ emri })) : webExcelatRef.current;
    if (!lista.length) {
      bajtetEFundit.current = LISTE_BOSH;
      setExcel(null);
      setGabimiExcel("");
      return;
    }
    if (!heshtur) setPoLexohet(true);
    try {
      const teLexuarat = [];
      const tePerpunuarit = [];
      for (const { emri, bajtet: bajtetWeb } of lista) {
        const bajtet = eshteDesktop ? await window.labels.lexoExcel(emri) : bajtetWeb;
        const kush = lista.length > 1 ? `${emriISkedarit(emri)}: ` : "";
        if (!bajtet) throw new Error(`${kush}Skedari nuk u gjet. Zgjidheni përsëri.`);
        if (bajtet.gabim) throw new Error(kush + bajtet.gabim);
        tePerpunuarit.push({ emri, bajtet });
      }
      const njesoj = (a, b) => a.emri === b?.emri && a.bajtet.length === b.bajtet.length && a.bajtet.every((v, i) => v === b.bajtet[i]);
      const eFundit = bajtetEFundit.current;
      if (vetemNdryshimet && eFundit.length === tePerpunuarit.length && tePerpunuarit.every((x, i) => njesoj(x, eFundit[i]))) return;
      for (const { emri, bajtet } of tePerpunuarit) teLexuarat.push({ emri, rezultati: lexoExcelin(bajtet, hartatRef.current) });
      const iRi = bashkoExcelat(teLexuarat);
      if (!iRi.fletet.length) throw new Error(lista.length > 1 ? "Excel-at janë bosh: asnjë fletë me të dhëna." : "Excel-i është bosh: asnjë fletë me të dhëna.");
      setExcel(iRi);
      bajtetEFundit.current = tePerpunuarit;
      setGabimiExcel("");
      setFletaAktive((f) => (iRi.fletet.some((x) => x.emri === f) ? f : (iRi.fletet.find((x) => x.produktet.length) || iRi.fletet[0]).emri));
    } catch (err) {
      if (!heshtur) {
        bajtetEFundit.current = LISTE_BOSH;
        setExcel(null);
        setGabimiExcel(err?.message || String(err));
      }
    } finally {
      if (!heshtur) setPoLexohet(false);
    }
  }, []);

  useEffect(() => {
    lexoSkedaret();
  }, [celesiSkedareve, lexoSkedaret]);

  // Shfletuesi: Excel-at e fundit rikthehen pas rifreskimit të faqes.
  useEffect(() => {
    if (eshteDesktop) return;
    lexoExcelatERuajtur().then((r) => r.length && setWebExcelat((x) => (x.length ? x : r)));
  }, []);
  const ndryshoWebExcelat = useCallback((lista) => {
    setWebExcelat(lista);
    if (lista.length) ruajExcelat(lista);
    else fshiExcelin();
  }, []);
  // Shfletuesi: Excel-at e zgjedhur ose të lëshuar; "shto" i shton te të hapurit, ndryshe i zëvendëson.
  const hapSkedaretWeb = useCallback(
    async (skedaretI, { shto = false } = {}) => {
      const teGjitha = Array.from(skedaretI || []);
      if (!teGjitha.length) return;
      const teMira = teGjitha.filter((f) => /\.(xlsx|xlsm|xls|ods|csv)$/i.test(f.name));
      if (!teMira.length) {
        setGabimiExcel("Zgjidhni një Excel (xlsx, xls, ods) ose CSV.");
        return;
      }
      const koha = Date.now();
      const teRinjte = await Promise.all(teMira.map(async (f, i) => ({ emri: f.name, bajtet: new Uint8Array(await f.arrayBuffer()), koha: koha + i })));
      if (!shto) setTeHequrat({});
      ndryshoWebExcelat(shto ? [...webExcelatRef.current, ...teRinjte] : teRinjte);
    },
    [ndryshoWebExcelat]
  );
  // Excel-at e lëshuar në dritare (App.jsx) në shfletues.
  useEffect(() => {
    if (excelILeshuar?.skedaret?.length && !eshteDesktop) hapSkedaretWeb(excelILeshuar.skedaret);
  }, [excelILeshuar, hapSkedaretWeb]);
  // Lidhja e re e kolonave: i njëjti Excel rilexohet me të.
  const hartatEPara = useRef(hartat);
  useEffect(() => {
    if (hartatEPara.current === hartat) return;
    hartatEPara.current = hartat;
    lexoSkedaret({ heshtur: true });
  }, [hartat, lexoSkedaret]);

  const ruajLidhjen = (celesi, harta) => {
    ndryshoCilesimet({ hartatEKolonave: { ...hartat, [celesi]: harta } });
    setLidhja(null);
    mesazh("success", "Lidhja e kolonave u ruajt - vlen edhe për Excel-at e tjerë me të njëjtat tituj.");
  };
  const hiqLidhjen = (f) => {
    const { [celesiIHartes(f.emriNeExcel ?? f.emri, f.titujt, f.mostra)]: _hequr, ...tjerat } = hartat;
    ndryshoCilesimet({ hartatEKolonave: tjerat });
    setLidhja(null);
  };

  // Kthimi nga Excel-i (pas ruajtjes) e rilexon vetë listën - vetëm kur skedari ka ndryshuar.
  useEffect(() => {
    if (!skedari || !eshteDesktop) return undefined;
    const neFokus = () => lexoSkedaret({ heshtur: true, vetemNdryshimet: true });
    window.addEventListener("focus", neFokus);
    return () => window.removeEventListener("focus", neFokus);
  }, [skedari, lexoSkedaret]);

  // "Hap Excel-in" / "Ndrysho" zëvendëson Excel-at e hapur; "Shto Excel" i shton. Lejohen disa njëherësh.
  const zgjidhSkedarin = async ({ shto = false } = {}) => {
    if (!eshteDesktop) {
      shtoNeWeb.current = shto;
      return inputiExcel.current?.click();
    }
    const r = await window.labels.zgjidhExcel();
    const zgjedhur = (Array.isArray(r) ? r : r ? [r] : []).filter(Boolean);
    if (!zgjedhur.length) return;
    const lista = shto ? [...skedaret, ...zgjedhur.filter((s) => !skedaret.includes(s))] : zgjedhur;
    if (!shto) setTeHequrat({});
    if (lista.join("\n") === skedaret.join("\n")) lexoSkedaret();
    else vendosSkedaret(lista);
  };
  const hiqSkedarin = (i) => {
    if (eshteDesktop) vendosSkedaret(skedaret.filter((_, j) => j !== i));
    else ndryshoWebExcelat(webExcelat.filter((_, j) => j !== i));
  };

  // Fletët e Excel-it + "Produktet e mia" (gjithmonë, edhe pa Excel).
  const fletet = useMemo(() => [...(excel?.fletet || []), { emri: TE_MIAT_PRODUKTET, produktet: LISTE_BOSH, eMia: true }], [excel]);
  useEffect(() => {
    if (!fletet.some((f) => f.emri === fletaAktive)) setFletaAktive(fletet[0].emri);
  }, [fletet, fletaAktive]);

  // Produktet e shtuara dhe ndryshimet ruhen në disk; ngarkohen një herë, ruhen pak pas çdo ndryshimi.
  const uNgarkuanProduktet = useRef(false);
  useEffect(() => {
    lexoProduktet().then((v) => {
      setNdryshimet(v.ndryshimet);
      setTeShtuarat(v.teShtuarat);
      setKopjet(v.kopjet);
      uNgarkuanProduktet.current = true;
    });
  }, []);
  useEffect(() => {
    if (!uNgarkuanProduktet.current) return undefined;
    const t = setTimeout(() => ruajProduktet({ ndryshimet, teShtuarat, kopjet }).catch((err) => console.error("Produktet nuk u ruajtën:", err)), 400);
    return () => clearTimeout(t);
  }, [ndryshimet, teShtuarat, kopjet]);

  const fleta = fletet.find((f) => f.emri === fletaAktive) || null;
  const teHequrat_ = teHequrat[fletaAktive] || SET_BOSH;
  const ndryshimetEFletes = ndryshimet[fletaAktive] || BOSH;
  const teShtuaratEFletes = teShtuarat[fletaAktive] || LISTE_BOSH;
  const produktetEFletes = useMemo(() => ndertoProduktet(fleta, ndryshimetEFletes, teShtuaratEFletes), [fleta, ndryshimetEFletes, teShtuaratEFletes]);
  const numriINdryshimeve = Object.keys(ndryshimetEFletes).length + teShtuaratEFletes.length;

  const ndryshoFushen = (p, fusha, vlera) =>
    setNdryshimet((t) => {
      const eFletes = t[fletaAktive] || {};
      const iProduktit = eFletes[p.nr] || {
        name: p.name,
        code: p.code,
        barcode: p.barcode,
        qmimi: teksti(p.price),
        qmimiRi: teksti(p.qmimiPasZbritjes),
        origjina: p.origjinaMeDore ? p.origin : "",
      };
      return { ...t, [fletaAktive]: { ...eFletes, [p.nr]: { ...iProduktit, [fusha]: vlera } } };
    });
  // Vlera e fushës në editor: teksti i shkruar, ndryshe ajo nga Excel-i.
  const fusha = (p, emri, ngaProdukti) => ndryshimetEFletes[p.nr]?.[emri] ?? ngaProdukti;

  const shtoProdukt = () => {
    const nr = `s${Date.now().toString(36)}`;
    setTeShtuarat((t) => ({ ...t, [fletaAktive]: [...(t[fletaAktive] || []), nr] }));
    setRedaktim(true);
    setKerkimi("");
  };
  const fshijTeShtuarin = (nr) => {
    setTeShtuarat((t) => ({ ...t, [fletaAktive]: (t[fletaAktive] || []).filter((x) => x !== nr) }));
    setNdryshimet((t) => {
      const { [nr]: _hequr, ...tjera } = t[fletaAktive] || {};
      return { ...t, [fletaAktive]: tjera };
    });
  };
  const riktheNgaExceli = (nr) =>
    setNdryshimet((t) => {
      const { [nr]: _hequr, ...tjera } = t[fletaAktive] || {};
      return { ...t, [fletaAktive]: tjera };
    });
  // Fshirja e produktit nga lista (i shtuari fshihet krejt, rreshti i Excel-it shënohet { fshire: true } - Excel-i
  // s'preket) dhe rikthimi si në Excel - në të dyja pamjet e tabelës (edhe pa "Ndrysho").
  const fshiProduktin = (p) =>
    p.iShtuar
      ? fshijTeShtuarin(p.nr)
      : setNdryshimet((t) => ({ ...t, [fletaAktive]: { ...(t[fletaAktive] || {}), [p.nr]: { fshire: true } } }));
  const veprimetERreshtit = (p) => (
    <span className="d-inline-flex gap-2">
      {!p.iShtuar && ndryshimetEFletes[p.nr] && (
        <button type="button" className="btn btn-link p-0 text-info" title="Rikthe si në Excel" aria-label="Rikthe si në Excel" onClick={() => riktheNgaExceli(p.nr)}>
          <FontAwesomeIcon icon={faRotateLeft} />
        </button>
      )}
      <button
        type="button"
        className="btn btn-link p-0 text-danger"
        title={p.iShtuar ? "Fshije këtë produkt të shtuar" : "Fshije nga lista (Excel-i s'preket; rikthehet me \"Rikthe si në Excel\")"}
        aria-label="Fshije produktin"
        onClick={() => fshiProduktin(p)}
      >
        <FontAwesomeIcon icon={faTrash} />
      </button>
    </span>
  );
  const hiqTeGjithaNdryshimet = () => {
    setNdryshimet((t) => ({ ...t, [fletaAktive]: {} }));
    setTeShtuarat((t) => ({ ...t, [fletaAktive]: [] }));
  };
  const origjinat = useMemo(() => opsionetEOrigjines(), []);

  // Prek për ta ndryshuar: një qelizë bëhet fushë; Enter / klikim jashtë e mbyll, Esc e kthen siç ishte.
  const [qelizaAktive, setQelizaAktive] = useState(null); // { nr, fusha, fillimi, kishte }
  const eshteAktive = (p, emri) => qelizaAktive?.nr === p.nr && qelizaAktive?.fusha === emri;
  const hapQelizen = (p, emri, vlera) => setQelizaAktive({ nr: p.nr, fusha: emri, fillimi: vlera, kishte: Boolean(ndryshimetEFletes[p.nr]) });
  const mbyllQelizen = () => setQelizaAktive(null);
  const anuloQelizen = (p) => {
    const q = qelizaAktive;
    if (q) {
      if (q.kishte) ndryshoFushen(p, q.fusha, q.fillimi);
      else riktheNgaExceli(p.nr);
    }
    setQelizaAktive(null);
  };
  const tastetEQelizes = (p) => (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      mbyllQelizen();
    } else if (e.key === "Escape") {
      e.preventDefault();
      anuloQelizen(p);
    }
  };
  const qelizaPrek = (p, emri, vlera, shfaqja, { gjeresia, numer = false, klasa = "", tdKlasa = "" } = {}) => (
    <td
      className={`lb-prek ${tdKlasa}`}
      title={eshteAktive(p, emri) ? undefined : "Kliko për ta ndryshuar"}
      onClick={() => !eshteAktive(p, emri) && hapQelizen(p, emri, fusha(p, emri, vlera))}
    >
      {eshteAktive(p, emri) ? (
        <Qeliza
          autoFocus
          numer={numer}
          gjeresia={gjeresia}
          className={`lb-qeliza ${klasa}`}
          vlera={fusha(p, emri, vlera)}
          onNdrysho={(v) => ndryshoFushen(p, emri, v)}
          onFocus={(e) => e.target.select()}
          onBlur={mbyllQelizen}
          onKeyDown={tastetEQelizes(p)}
        />
      ) : (
        shfaqja
      )}
    </td>
  );
  const opsionetEOrigjinesPer = (p) => (
    <>
      <option value="">Automatike{!p.origjinaMeDore && p.origin ? ` (${emriShtetit(p.origin)})` : ""}</option>
      {origjinat.map((g) => (
        <optgroup key={g.label} label={g.label}>
          {g.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </optgroup>
      ))}
    </>
  );
  const produktet = useMemo(() => produktetEFletes.filter((p) => !p.gabim && !teHequrat_.has(p.nr)), [produktetEFletes, teHequrat_]);
  // Kopjet: fusha "Kopje" e rreshtit, ndryshe kolona "Kopje" e Excel-it, ndryshe 1. Çdo kopje = një etiketë më shumë.
  const kopjetEFletes = kopjet[fletaAktive] || BOSH;
  const kopjaE = useCallback((p) => kopjaNga(kopjetEFletes, p, MAKS_KOPJE), [kopjetEFletes]);
  // "Printo bashkë": etiketat e fletëve të tjera të zgjedhura (secila me zgjedhjet, ndryshimet dhe kopjet e veta)
  // dalin pas atyre të fletës aktive, me të njëjtin shabllon - në të njëjtat faqe, pa letër bosh mes tyre.
  const [fletetBashke, setFletetBashke] = useState(LISTE_BOSH);
  const fletetMeProdukte = useMemo(
    () => fletet.filter((f) => f.produktet.some((p) => !p.gabim) || teShtuarat[f.emri]?.length),
    [fletet, teShtuarat]
  );
  const fletetEBashkuara = useMemo(
    () => fletetMeProdukte.filter((f) => f.emri !== fletaAktive && fletetBashke.includes(f.emri)),
    [fletetMeProdukte, fletaAktive, fletetBashke]
  );
  const produktetEBashkuara = useMemo(
    () =>
      fletetEBashkuara.flatMap((f) => {
        const hequr = teHequrat[f.emri] || SET_BOSH;
        const kp = kopjet[f.emri] || BOSH;
        return ndertoProduktet(f, ndryshimet[f.emri] || BOSH, teShtuarat[f.emri] || LISTE_BOSH)
          .filter((p) => !p.gabim && !hequr.has(p.nr))
          .flatMap((p) => Array(kopjaNga(kp, p, MAKS_KOPJE)).fill(p));
      }),
    [fletetEBashkuara, teHequrat, kopjet, ndryshimet, teShtuarat]
  );
  const ndryshoBashke = (emri, po) => setFletetBashke((l) => (po ? [...l.filter((x) => x !== emri), emri] : l.filter((x) => x !== emri)));
  const produktetPerPrintim = useMemo(
    () => [...produktet.flatMap((p) => Array(kopjaE(p)).fill(p)), ...produktetEBashkuara],
    [produktet, kopjaE, produktetEBashkuara]
  );
  const ndryshoKopjet = (nr, vlera) =>
    setKopjet((t) => ({
      ...t,
      [fletaAktive]: { ...(t[fletaAktive] || {}), [nr]: vlera === "" ? "" : String(Math.max(1, Math.min(MAKS_KOPJE, parseInt(vlera, 10) || 1))) },
    }));
  const teDukshmit = useMemo(() => {
    const k = kerkimi.trim().toLowerCase();
    return k ? produktetEFletes.filter((p) => `${p.name} ${p.barcode} ${p.code}`.toLowerCase().includes(k)) : produktetEFletes;
  }, [produktetEFletes, kerkimi]);

  // Tabela vizaton vetëm rreshtat që duken (+ disa sipër/poshtë): me mijëra produkte (p.sh. 2351) çdo rresht ka fusha,
  // checkbox dhe flamur - të gjitha njëherësh e bllokonin programin dhe lëvizjen. Hapësirat sipër/poshtë mbajnë
  // lartësinë e plotë, që shiriti i lëvizjes të jetë i saktë.
  const tabelaRef = useRef(null);
  const [dritarja, setDritarja] = useState({ lart: 0, lartesia: 900, gjeresia: 0 });
  const rafiLevizjes = useRef(0);
  const vezhguesiITabeles = useRef(null);
  const matDritaren = useCallback(() => {
    cancelAnimationFrame(rafiLevizjes.current);
    rafiLevizjes.current = requestAnimationFrame(() => {
      const el = tabelaRef.current;
      if (el) setDritarja({ lart: el.scrollTop, lartesia: el.clientHeight || 900, gjeresia: el.clientWidth });
    });
  }, []);
  const vendosTabelen = useCallback(
    (el) => {
      tabelaRef.current = el;
      vezhguesiITabeles.current?.disconnect();
      if (!el) return;
      setDritarja({ lart: el.scrollTop, lartesia: el.clientHeight || 900, gjeresia: el.clientWidth });
      // Dritarja e zmadhuar tregon më shumë rreshta edhe pa lëvizur tabelën.
      vezhguesiITabeles.current = new ResizeObserver(matDritaren);
      vezhguesiITabeles.current.observe(el);
    },
    [matDritaren]
  );
  const RRESHTA_SHTESE = 12;
  // Lartësia e secilit rresht matet VETËM një herë (emrat e gjatë thyhen në disa rreshta). Një lartësi e vetme për të
  // gjithë, e rimatur në çdo vizatim, ndërronte pa fund mes rreshtave të shkurtër e të lartë dhe React-i e zbardhte dritaren.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const lartesite = useMemo(() => ({ matur: new Map(), baza: 52 }), [fletaAktive, redaktim, dritarja.gjeresia]);
  const [matja, setMatja] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const pozitat = useMemo(() => pozitatERreshtave(teDukshmit, lartesite.matur, lartesite.baza), [teDukshmit, lartesite, matja]);
  const { fillimi: fillimiIRreshtave, fundi: fundiIRreshtave } = dritarjaERreshtave(pozitat, dritarja.lart, dritarja.lartesia, RRESHTA_SHTESE);
  const rreshtatNeEkran = useMemo(() => teDukshmit.slice(fillimiIRreshtave, fundiIRreshtave), [teDukshmit, fillimiIRreshtave, fundiIRreshtave]);
  useLayoutEffect(() => {
    const rreshtat = tabelaRef.current?.querySelectorAll("tbody tr[data-rr]");
    if (!rreshtat || rreshtat.length < 2) return undefined;
    const { matur } = lartesite;
    const eParaHere = !matur.size;
    let teReja = 0;
    // Me hapësirën mes rreshtave: nga fillimi i rreshtit te fillimi i tjetrit.
    for (let i = 0; i < rreshtat.length - 1; i++) {
      const nr = rreshtatNeEkran[i]?.nr;
      const h = rreshtat[i + 1].offsetTop - rreshtat[i].offsetTop;
      if (nr === undefined || matur.has(nr) || h <= 10) continue;
      matur.set(nr, h);
      teReja += 1;
    }
    if (!teReja) return undefined;
    // Rreshtat ende të pamatur: mesatarja e të parëve.
    if (eParaHere) lartesite.baza = [...matur.values()].reduce((a, b) => a + b, 0) / matur.size;
    const raf = requestAnimationFrame(() => setMatja((m) => m + 1));
    return () => cancelAnimationFrame(raf);
  }, [rreshtatNeEkran, lartesite]);
  // Fletë tjetër ose kërkim i ri: tabela kthehet në krye.
  useEffect(() => {
    if (tabelaRef.current) tabelaRef.current.scrollTop = 0;
    setDritarja((d) => ({ ...d, lart: 0 }));
  }, [fletaAktive, kerkimi]);

  const ndryshoZgjedhjen = (nr, zgjedhur) =>
    setTeHequrat((t) => {
      const s = new Set(t[fletaAktive] || []);
      if (zgjedhur) s.delete(nr);
      else s.add(nr);
      return { ...t, [fletaAktive]: s };
    });
  const zgjidhTeGjitha = (zgjedhur) =>
    setTeHequrat((t) => {
      const s = new Set(t[fletaAktive] || []);
      teDukshmit.forEach((p) => (zgjedhur ? s.delete(p.nr) : s.add(p.nr)));
      return { ...t, [fletaAktive]: s };
    });

  // Pastro: si në fillim, pa Excel - mbyllet skedari (s'kujtohet më), fshihen produktet e shtuara këtu (edhe
  // "Produktet e mia"), ndryshimet, kopjet dhe zgjedhjet. Skedari i Excel-it në disk s'preket.
  const [pastrimi, setPastrimi] = useState(false);
  const kaShtuaraOseNdryshime =
    Object.values(teShtuarat).some((l) => l?.length) || Object.values(ndryshimet).some((n) => n && Object.keys(n).length);
  const pastroGjithcka = () => {
    setPastrimi(false);
    vendosSkedaret([]);
    if (!eshteDesktop) ndryshoWebExcelat([]);
    setExcel(null);
    setGabimiExcel("");
    setTeShtuarat({});
    setNdryshimet({});
    setKopjet({});
    setTeHequrat({});
    setKerkimi("");
    setRedaktim(false);
  };

  /* ---------- Shabllonet ---------- */

  useEffect(() => {
    let aktiv = true;
    listaEShablloneve().then((lista) => {
      if (!aktiv) return;
      const teMiat = {};
      lista.forEach((s) => {
        const sh = normalizoShabllonin(s.permbajtja);
        if (sh && !shablloniTermik(sh)) teMiat[`sh:${s.id}`] = { emri: s.emri, pershkrimi: `${pershkrimiLetres(sh)} · shabllon i juaji`, shablloni: sh };
      });
      setShabllonetEMia(teMiat);
    });
    ngarkoFontetEQmimores().then((f) => aktiv && setFontet(f));
    return () => {
      aktiv = false;
    };
  }, []);

  const shabllonet = useMemo(() => ({ ...SHABLLONET_GATI, ...shabllonetEMia }), [shabllonetEMia]);
  const tabet = useMemo(() => {
    const lista = KATEGORITE_E_SHABLLONEVE.map((k) => ({
      ...k,
      celesat: Object.keys(SHABLLONET_GATI).filter((c) => SHABLLONET_GATI[c].kategoria === k.celesi),
    })).filter((k) => k.celesat.length > 0);
    lista.push({ celesi: TE_MIAT, emri: "Të miat", celesat: Object.keys(shabllonetEMia) });
    return lista;
  }, [shabllonetEMia]);

  // Shablloni i fletës: zgjedhja e ruajtur, ndryshe sugjerimi sipas emrit të fletës.
  const celesiAktiv = useMemo(() => {
    const iRuajtur = cilesimet.shabllonetSipasFletes?.[fletaAktive];
    if (shabllonet[iRuajtur] || iRuajtur === AUTO_SH) return iRuajtur;
    const s = shablloniISugjeruar(fleta?.emriNeExcel ?? fletaAktive);
    if (s.startsWith("kategoria:")) return tabet.find((t) => t.celesi === s.slice(10))?.celesat[0] || Object.keys(shabllonet)[0];
    return shabllonet[s] ? s : Object.keys(shabllonet)[0];
  }, [cilesimet.shabllonetSipasFletes, fletaAktive, fleta, shabllonet, tabet]);

  // Rregullimet e fletës (hapësirat, margjina, orientimi) ruhen për çdo shabllon: parazgjedhja e shabllonit
  // (fletaEParazgjedhur - sa më shumë etiketa në A4) + ndryshimet e përdoruesit te fletaSipasShabllonit.
  const ndryshimetERregullimit = cilesimet.fletaSipasShabllonit?.[celesiAktiv] || null;
  const ndryshoRregullimin = (n) =>
    ndryshoCilesimet({
      fletaSipasShabllonit: { ...(cilesimet.fletaSipasShabllonit || {}), [celesiAktiv]: { ...(ndryshimetERregullimit || {}), ...n } },
    });
  const riktheRregullimin = () => {
    const { [celesiAktiv]: _hiqet, ...tjerat } = cilesimet.fletaSipasShabllonit || {};
    ndryshoCilesimet({ fletaSipasShabllonit: tjerat });
  };

  const zgjidhShabllonin = (celesi) =>
    ndryshoCilesimet({ shabllonetSipasFletes: { ...(cilesimet.shabllonetSipasFletes || {}), [fletaAktive]: celesi } });

  const tabiAktiv = tabet.find((t) => t.celesi === tabi) || tabet.find((t) => t.celesat.includes(celesiAktiv)) || tabet[0];
  const nenkategorite = tabiAktiv && tabiAktiv.celesi !== TE_MIAT ? nenkategoriteE(tabiAktiv.celesi) : [];
  const celesatETabit = (tabiAktiv?.celesat || []).filter((c) => !nenTabi || !nenkategorite.includes(nenTabi) || shabllonet[c]?.nenkategoria === nenTabi);

  // "Automatik me shabllone": një shabllon për çdo rast (normal / zbritje / shumicë), çdo grup në fletët e veta.
  const meAutomatik = celesiAktiv === AUTO_SH;
  const shablloneA4 = useMemo(() => Object.keys(shabllonet).filter((c) => planiFletes(shabllonet[c].shablloni)), [shabllonet]);
  const zgjedhjetAuto = useMemo(() => {
    const ruajtur = cilesimet.automatikMeShabllone || {};
    return Object.fromEntries(
      Object.entries(AUTO_PARAZGJEDHJE).map(([rasti, parazgjedhur]) => [rasti, shablloneA4.includes(ruajtur[rasti]) ? ruajtur[rasti] : shablloneA4.includes(parazgjedhur) ? parazgjedhur : shablloneA4[0]])
    );
  }, [cilesimet.automatikMeShabllone, shablloneA4]);
  const numriSipasRastit = useMemo(() => {
    if (!meAutomatik) return {};
    const g = ndajSipasRastit(produktetPerPrintim);
    return Object.fromEntries(Object.entries(g).map(([rasti, lista]) => [rasti, lista.length]));
  }, [meAutomatik, produktetPerPrintim]);
  const ndryshoZgjedhjenAuto = (rasti, celesi) => ndryshoCilesimet({ automatikMeShabllone: { ...zgjedhjetAuto, [rasti]: celesi } });
  const emriIShabllonit = meAutomatik ? "Automatik me shabllone" : shabllonet[celesiAktiv]?.emri || "";
  const shablloniAktiv = (meAutomatik ? shabllonet[zgjedhjetAuto.klasike]?.shablloni : shabllonet[celesiAktiv]?.shablloni) || null;
  const [shablloniGati, setShablloniGati] = useState(null);
  useEffect(() => {
    let aktiv = true;
    setShablloniGati(null);
    if (!shablloniAktiv) return undefined;
    pergatitImazhet(shablloniAktiv)
      .then((sh) => (cilesimet.bardhEZi !== false ? shablloniBardhEZi(sh) : sh))
      .then((sh) => aktiv && setShablloniGati(sh))
      .catch(() => aktiv && setShablloniGati(shablloniAktiv));
    return () => {
      aktiv = false;
    };
  }, [shablloniAktiv, cilesimet.bardhEZi]);

  const meDate = shablloniAktiv ? perdorFushen(shablloniAktiv, "data") : false;
  const meZbritje = shablloniAktiv ? shablloniKaZbritje(shablloniAktiv) : false;
  const formati = shablloniAktiv ? rrjetaEShabllonit(shablloniAktiv) : { kolonat: 1, rreshtat: 1 };
  // Plani i fletës sipas orientimit dhe hapësirave të zgjedhura (numri i etiketave për fletë del nga ai).
  const rregullimi = { ...fletaEParazgjedhur(shablloniAktiv), ...(ndryshimetERregullimit || {}) };
  const plani = shablloniAktiv ? planiFletes(shablloniAktiv, rregullimi.orientimi || "auto", Number(rregullimi.hapesiraH) || 0, Number(rregullimi.hapesiraV) || 0, Number(rregullimi.margjina) || 0) : null;
  const perFaqe = plani ? plani.perFaqe : formati.kolonat * formati.rreshtat;
  const numriMeZbritje = produktet.filter((p) => p.discount > 0).length;

  /* ---------- Flamujt ---------- */

  const kodet = useMemo(() => [...new Set([...produktetEFletes, ...produktetEBashkuara].map((p) => p.origin).filter(Boolean))].sort().join(","), [produktetEFletes, produktetEBashkuara]);
  useEffect(() => {
    if (!kodet) return undefined;
    let aktiv = true;
    const lista = kodet.split(",");
    ngarkoFlamujt(lista).then((f) => aktiv && setFlamujt((x) => ({ ...x, ...f })));
    Promise.all(lista.map(async (k) => [k, await flamuriSiPng(k, 240).catch(() => null)])).then(async (c) => {
      if (!aktiv) return;
      const teMira = c.filter(([, png]) => png);
      setFlamujtPng((x) => ({ ...x, ...Object.fromEntries(teMira) }));
      const bz = await Promise.all(teMira.map(async ([k, png]) => [k, await flamuriPngBardhEZi(png).catch(() => png)]));
      if (aktiv) setFlamujtBZ((x) => ({ ...x, ...Object.fromEntries(bz) }));
    });
    return () => {
      aktiv = false;
    };
  }, [kodet]);

  const opsionet = useMemo(
    () => ({
      shfaqBarkodin: cilesimet.shfaqBarkodin !== false,
      shfaqEuro: cilesimet.shfaqEuro !== false,
      shfaqFlamurin: cilesimet.shfaqFlamurin !== false,
      // Shumica e printerave në dyqane janë bardh e zi: parazgjedhja.
      bardhEZi: cilesimet.bardhEZi !== false,
      shfaqShtetin: cilesimet.shfaqShtetin !== false,
      zmadhoNeVendinELire: cilesimet.zmadhoNeVendinELire !== false,
      barkodiNeMes: cilesimet.barkodiNeMes !== false,
      numratMeTeLarte: cilesimet.numratMeTeLarte === true,
      vijatEPrerjes: cilesimet.vijatEPrerjes === true || cilesimet.vijatEPrerjes === false ? cilesimet.vijatEPrerjes : null,
      stiliQmimit: cilesimet.stiliQmimit === "dhjetore" ? "dhjetore" : "centet",
      tekstet: { data },
      flamujtPng: cilesimet.bardhEZi !== false ? flamujtBZ : flamujtPng,
      fontet,
      shablloni: shablloniGati || shablloniAktiv,
      emriBiznesit: cilesimet.emriBiznesit || "",
      hapesiraH: Number(rregullimi.hapesiraH) || 0,
      hapesiraV: Number(rregullimi.hapesiraV) || 0,
      orientimi: rregullimi.orientimi || "auto",
      margjina: Number(rregullimi.margjina) || 0,
      // Shfletuesi: korrigjimi i printerit futet në PDF (në desktop e bën printimi direkt).
      ...(eshteDesktop ? {} : { zhvendosjaX: kalibrimiI(cilesimet.kalibrimet, PRINTERI_I_SHFLETUESIT).x, zhvendosjaY: kalibrimiI(cilesimet.kalibrimet, PRINTERI_I_SHFLETUESIT).y }),
    }),
    [cilesimet.shfaqBarkodin, cilesimet.shfaqEuro, cilesimet.shfaqFlamurin, cilesimet.bardhEZi, cilesimet.shfaqShtetin, cilesimet.zmadhoNeVendinELire, cilesimet.barkodiNeMes, cilesimet.numratMeTeLarte, cilesimet.vijatEPrerjes, cilesimet.stiliQmimit, cilesimet.emriBiznesit, rregullimi.hapesiraH, rregullimi.hapesiraV, rregullimi.orientimi, rregullimi.margjina, cilesimet.kalibrimet, data, flamujtPng, flamujtBZ, fontet, shablloniGati, shablloniAktiv]
  );

  /* ---------- Historiku i printimeve: e njëjta çmimore s'printohet dy herë pa e ditur ---------- */

  const [historiku, setHistoriku] = useState([]);
  useEffect(() => {
    lexoHistorikun().then(setHistoriku);
  }, []);
  const indeksi = useMemo(() => indeksoHistorikun(historiku), [historiku]);
  // Gjurma varet vetëm nga ajo që del në letër (jo nga fontet/flamujt që ngarkohen).
  const opsionetEGjurmes = useMemo(
    () => ({ b: opsionet.shfaqBarkodin, e: opsionet.shfaqEuro, f: opsionet.shfaqFlamurin, bz: opsionet.bardhEZi, sh: opsionet.shfaqShtetin, zv: opsionet.zmadhoNeVendinELire, bm: opsionet.barkodiNeMes, nl: opsionet.numratMeTeLarte, vp: opsionet.vijatEPrerjes, s: opsionet.stiliQmimit, d: opsionet.tekstet.data, n: opsionet.emriBiznesit, h: opsionet.hapesiraH, v: opsionet.hapesiraV, o: opsionet.orientimi, m: opsionet.margjina, a: meAutomatik ? zgjedhjetAuto : null }),
    [opsionet, meAutomatik, zgjedhjetAuto]
  );
  const [gjurmet, setGjurmet] = useState(null); // { puna, etiketat } për produktet aktuale
  useEffect(() => {
    let aktiv = true;
    if (!shablloniAktiv || !produktet.length) {
      setGjurmet(null);
      return undefined;
    }
    const t = setTimeout(() => {
      gjurmetEPunes(shablloniAktiv, opsionetEGjurmes, produktet)
        .then((g) => aktiv && setGjurmet(g))
        .catch(() => aktiv && setGjurmet(null));
    }, 200);
    return () => {
      aktiv = false;
      clearTimeout(t);
    };
  }, [shablloniAktiv, opsionetEGjurmes, produktet]);
  const teprinturat = useMemo(() => {
    if (!gjurmet || gjurmet.etiketat.length !== produktet.length) return [];
    return produktet.map((p, i) => ({ p, rec: indeksi.sipasEtiketes.get(gjurmet.etiketat[i]) })).filter((x) => x.rec);
  }, [gjurmet, produktet, indeksi]);
  const iFundit = teprinturat.reduce((m, x) => (!m || x.rec.koha > m.koha ? x.rec : m), null);
  const hiqTePrinturat = () =>
    setTeHequrat((t) => {
      const s = new Set(t[fletaAktive] || []);
      teprinturat.forEach(({ p }) => s.add(p.nr));
      return { ...t, [fletaAktive]: s };
    });

  const [konfirmimi, setKonfirmimi] = useState(null); // { rec, vazhdo } kur e njëjta punë është printuar më parë
  const uRegjistrua = useRef(false);
  const regjistro = async (menyra) => {
    if (!pdf?.puna || uRegjistrua.current) return;
    uRegjistrua.current = true;
    try {
      setHistoriku(await regjistroPunen({ ...pdf.puna, menyra }));
    } catch (err) {
      console.error("Printimi nuk u regjistrua:", err);
    }
  };

  const produktiParapamjes = useMemo(() => {
    if (!produktet.length) return { name: "Emri i produktit", price: 2.99, barcode: "3800000000005", origin: "XK", discount: meZbritje ? 20 : null };
    return (meZbritje && produktet.find((p) => p.discount > 0)) || produktet[0];
  }, [produktet, meZbritje]);

  useEffect(() => {
    if (fontet === undefined || !opsionet.shablloni) return undefined;
    const t = setTimeout(() => {
      try {
        setParapamja(vizatoQmimoren([produktiParapamjes], { ...opsionet, vetemNjeEtikete: true }).output("blob"));
      } catch (err) {
        console.error("Parapamja dështoi:", err);
      }
    }, 120);
    return () => clearTimeout(t);
  }, [fontet, produktiParapamjes, opsionet]);

  // Hapi i printimit: fleta e parë A4 me etiketat e saj (vetëm sa nxë një fletë - shpejt edhe me mijëra produkte).
  useEffect(() => {
    if (hapi !== 3 || fontet === undefined || !opsionet.shablloni || !produktetPerPrintim.length) {
      setFletaEPare(null);
      return undefined;
    }
    const t = setTimeout(() => {
      try {
        setFletaEPare(vizatoQmimoren(produktetPerPrintim.slice(0, Math.max(1, perFaqe)), opsionet).output("blob"));
      } catch (err) {
        console.error("Fleta e parë s'u shfaq:", err);
        setFletaEPare(null);
      }
    }, 150);
    return () => clearTimeout(t);
  }, [hapi, fontet, opsionet, produktetPerPrintim, perFaqe]);

  const gjeneroPdf = async () => {
    setPoGjenerohet(true);
    try {
      const g = await gjurmetEPunes(shablloniAktiv, opsionetEGjurmes, produktet);
      const krijo = async () => {
        const gati = async (shabllon) => {
          const sh = await pergatitImazhet(shabllon);
          return opsionet.bardhEZi ? shablloniBardhEZi(sh) : sh;
        };
        let doc;
        if (meAutomatik) {
          // Çdo rast me shabllonin e vet; rregullimet e fletës = parazgjedhja e shabllonit + ndryshimet e ruajtura për të.
          const sipasRastit = ndajSipasRastit(produktetPerPrintim);
          const grupet = [];
          for (const rasti of Object.keys(AUTO_PARAZGJEDHJE)) {
            const celesi = zgjedhjetAuto[rasti];
            if (!sipasRastit[rasti].length || !shabllonet[celesi]) continue;
            const sh = shabllonet[celesi].shablloni;
            const rr = { ...fletaEParazgjedhur(sh), ...(cilesimet.fletaSipasShabllonit?.[celesi] || {}) };
            grupet.push({
              shablloni: await gati(sh),
              products: sipasRastit[rasti],
              orientimi: rr.orientimi || "auto",
              hapesiraH: Number(rr.hapesiraH) || 0,
              hapesiraV: Number(rr.hapesiraV) || 0,
              margjina: Number(rr.margjina) || 0,
            });
          }
          doc = vizatoQmimoren(produktetPerPrintim, { ...opsionet, grupet });
        } else {
          doc = vizatoQmimoren(produktetPerPrintim, { ...opsionet, shablloni: await gati(shablloniAktiv) });
        }
        uRegjistrua.current = false;
        setPdf({
          blob: doc.output("blob"),
          filename: `${fletaAktive || "Qmimorja"} ${new Date().toISOString().slice(0, 10)}.pdf`,
          puna: { puna: g.puna, etiketat: g.etiketat, fleta: fletaAktive, shablloni: emriIShabllonit, numri: produktetPerPrintim.length },
        });
      };
      const rec = indeksi.sipasPunes.get(g.puna);
      if (rec) setKonfirmimi({ rec, vazhdo: krijo });
      else await krijo();
    } catch (err) {
      console.error("Gjenerimi i PDF-së dështoi:", err);
      mesazh("danger", "PDF-ja nuk u gjenerua.");
    } finally {
      setPoGjenerohet(false);
    }
  };

  /* ---------- Pamja: magjistar me hapa (si Migratori / Konfigurimi i FinanCare-s) ---------- */

  const kaEtiketa = produktetPerPrintim.length > 0 && Boolean(shablloniAktiv);
  const arsyeja = !produktetPerPrintim.length ? "Zgjidhni të paktën një produkt me çmim." : !shablloniAktiv ? "Zgjidhni një shabllon." : "";
  const parapamjaPamja = (
              <div className="ql-parapamja">
                <div className="ql-titulli-seksionit">Parapamja</div>
                <div className="ql-parapamja-kanvasi">
                  <PdfKanvasi blob={parapamja} gjeresia={600} emriKlases="ql-parapamja-faqe" />
                </div>
                <div className="ql-parapamja-info">
                  {shablloniAktiv ? (plani && !formati.veqmas ? `${shablloniAktiv.w} × ${shablloniAktiv.h} mm · ${plani.perFaqe} për fletë (${plani.orientimi === "l" ? "peisazh" : "portret"})` : pershkrimiLetres(shablloniAktiv)) : ""} · {produktetPerPrintim.length} etiketa · {Math.ceil(produktetPerPrintim.length / perFaqe) || 0} faqe
                  {fontet === null && <div className="mt-1 text-warning">Fonti nuk u ngarkua: etiketat dalin me Helvetica.</div>}
                </div>
              </div>
  );

  return (
    <div className="lb-printimi">
      <div className="lb-wizard">
        <aside className="lb-wizard-rail">
          <div className="lb-rail-titulli">
            <div className="lb-rail-ikona">
              <FontAwesomeIcon icon={faTags} />
            </div>
            <div className="d-flex flex-column" style={{ minWidth: 0 }}>
              <span className="lb-eyebrow">Çmimorja</span>
              <h2 className="lb-rail-h2 text-truncate">Printimi i etiketave</h2>
            </div>
          </div>
          <div className="lb-stepper">
            {HAPAT.map(([emri, pershkrimi], i) => {
              const kryer = i < hapi;
              const mundet = i !== hapi && (i === 0 || kaEtiketa);
              return (
                <button key={emri} type="button" className={`lb-step${i === hapi ? " on" : ""}${kryer ? " done" : ""}`} disabled={!mundet} onClick={() => mundet && setHapi(i)}>
                  <span className="n">{kryer ? <FontAwesomeIcon icon={faCheck} /> : i + 1}</span>
                  <span className="txt">
                    <b>{emri}</b>
                    <span>{pershkrimi}</span>
                  </span>
                </button>
              );
            })}
          </div>
          <div className="lb-rail-foot">
            <span className="lb-rail-label">Burimi</span>
            <b className="text-truncate" title={skedari || ""}>
              {emriSkedarit || "Pa Excel"}
            </b>
            <span className="text-white-50 small text-truncate">
              Fleta "{fletaAktive}" · {produktetPerPrintim.length} etiketa
            </span>
            {shablloniAktiv && <span className="text-white-50 small text-truncate">{emriIShabllonit}</span>}
          </div>
        </aside>

        <div className="lb-wizard-main">
          <div className="lb-wizard-body">
            {hapi === 0 && (
              <>
      <div className="lb-excel">
        <FontAwesomeIcon icon={faFileExcel} className="text-success fs-4" />
        <div className="lb-excel-emri">
          {skedaret.length > 1 ? (
            <>
              <div className="fw-semibold">{skedaret.length} Excel-a të hapur</div>
              <div className="lb-excel-lista">
                {skedaret.map((s, i) => (
                  <span key={`${s}-${i}`} className="lb-excel-skedari" title={eshteDesktop ? s : emriISkedarit(s)}>
                    <span className="text-truncate">{emriISkedarit(s)}</span>
                    <button type="button" className="lb-excel-hiq" aria-label={`Mbyll ${emriISkedarit(s)}`} title="Mbyll këtë Excel" onClick={() => hiqSkedarin(i)}>
                      <FontAwesomeIcon icon={faXmark} />
                    </button>
                  </span>
                ))}
              </div>
            </>
          ) : skedari ? (
            <>
              <div className="fw-semibold">{emriSkedarit}</div>
              <div className="text-white-50 small text-truncate">{eshteDesktop ? skedari : "Ruhet në këtë pajisje - zgjidheni përsëri pasi ta ndryshoni"}</div>
            </>
          ) : (
            <div className="text-white-50">Zgjidhni Excel-in me çmimet (p.sh. QmimePerRaft.xlsx) - edhe disa njëherësh.</div>
          )}
        </div>
        <input
          ref={inputiExcel}
          type="file"
          hidden
          multiple
          accept=".xlsx,.xls,.xlsm,.ods,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
          onChange={(e) => {
            hapSkedaretWeb(e.target.files, { shto: shtoNeWeb.current });
            e.target.value = "";
          }}
        />
        <Button size="sm" className="btn-save" onClick={() => zgjidhSkedarin()}>
          <FontAwesomeIcon icon={faFolderOpen} className="me-2" />
          {skedari ? "Ndrysho" : "Hap Excel-in"}
        </Button>
        {skedari && (
          <Button size="sm" variant="secondary" className="btn-cancel text-nowrap" title="Hap edhe një ose disa Excel-a pranë atyre që janë hapur" onClick={() => zgjidhSkedarin({ shto: true })}>
            <FontAwesomeIcon icon={faPlus} className="me-2" />
            Shto Excel
          </Button>
        )}
        <a className="btn btn-sm btn-cancel text-nowrap" href="/QmimePerRaft-bosh.xlsx" download="QmimePerRaft.xlsx" title="Shablloni i Excel-it pa produkte - plotësojeni dhe hapeni këtu">
          <FontAwesomeIcon icon={faDownload} className="me-2" />
          Excel bosh
        </a>
        <a className="btn btn-sm btn-cancel text-nowrap" href="/QmimePerRaft-shembuj.xlsx" download="QmimePerRaft-shembuj.xlsx" title="Shablloni i Excel-it me produkte shembull në çdo fletë">
          <FontAwesomeIcon icon={faDownload} className="me-2" />
          Me shembuj
        </a>
        {(skedari || kaShtuaraOseNdryshime) && (
          <Button variant="secondary" size="sm" className="btn-cancel text-nowrap" title="Mbyll Excel-in dhe fshi produktet e shtuara e ndryshimet - si në fillim (skedari në disk s'preket)" onClick={() => setPastrimi(true)}>
            <FontAwesomeIcon icon={faEraser} className="me-2" />
            Pastro
          </Button>
        )}
        {skedari && eshteDesktop && (
          <>
            <Button variant="secondary" size="sm" className="btn-cancel" title="Rilexo (pasi e keni ruajtur në Excel)" onClick={() => lexoSkedaret()}>
              <FontAwesomeIcon icon={faArrowsRotate} />
            </Button>
            <Button variant="secondary" size="sm" className="btn-cancel" title="Hape në Excel për ta ndryshuar" onClick={() => window.labels.hapExcel(skedaret[fleta?.skedari ?? 0] || skedari)}>
              <FontAwesomeIcon icon={faPenToSquare} className="me-2" />
              Ndrysho në Excel
            </Button>
          </>
        )}
      </div>
      {poLexohet && (
        <div className="text-white-50 small my-3">
          <Spinner size="sm" animation="border" className="me-2" /> Duke lexuar Excel-in...
        </div>
      )}
      {gabimiExcel && <div className="ql-shenim my-3">{gabimiExcel}</div>}
          <div className="ql-chips my-3" role="tablist">
            {fletet.map((f) => (
              <button
                key={f.emri}
                type="button"
                role="tab"
                aria-selected={f.emri === fletaAktive}
                className={`ql-chip${f.emri === fletaAktive ? " aktiv" : ""}`}
                onClick={() => {
                  setFletaAktive(f.emri);
                  setTabi("");
                  setNenTabi("");
                  setKerkimi("");
                }}
              >
                {f.eMia && <FontAwesomeIcon icon={faPlus} className="me-1" />}
                {f.emri}
                <span className="text-white-50 ms-2">{f.produktet.filter((p) => !p.gabim).length + (teShtuarat[f.emri]?.length || 0)}</span>
              </button>
            ))}
          </div>
          {fletetMeProdukte.some((f) => f.emri !== fletaAktive) && (
            <div className="lb-bashke mb-3">
              <div className="small fw-semibold mb-1">Printo bashkë me (në të njëjtat faqe, për të kursyer letër):</div>
              <div className="d-flex flex-wrap gap-3">
                {fletetMeProdukte
                  .filter((f) => f.emri !== fletaAktive)
                  .map((f) => (
                    <Form.Check
                      key={f.emri}
                      type="checkbox"
                      id={`bashke-${f.emri}`}
                      className="small"
                      label={f.emri}
                      checked={fletetBashke.includes(f.emri)}
                      onChange={(e) => ndryshoBashke(f.emri, e.target.checked)}
                    />
                  ))}
              </div>
              {fletetEBashkuara.length > 0 && (
                <div className="text-white-50 small mt-1">
                  +{produktetEBashkuara.length} etiketa nga {fletetEBashkuara.length === 1 ? "fleta tjetër" : `${fletetEBashkuara.length} fletë të tjera`} - dalin pas këtyre, me shabllonin e fletës "{fletaAktive}".
                </div>
              )}
            </div>
          )}
          {fleta && !fleta.eMia && (
            <div className={`ql-shenim ${fleta.titujt && fleta.titujt.menyra !== "permbajtja" ? "ql-shenim--info" : ""} d-flex justify-content-between align-items-center gap-2 mb-3`}>
              <span className="small">
                {!fleta.titujt ? (
                  <>Kolonat e fletës "{fleta.emri}" nuk u njohën (s'ka emër dhe çmim). Lidhini vetë - lidhja ruhet për herët e tjera.</>
                ) : (
                  <>
                    {fleta.titujt.menyra === "permbajtja"
                      ? "Pa tituj të njohur - kolonat u gjetën sipas përmbajtjes, kontrollojini: "
                      : fleta.titujt.menyra === "dore"
                        ? "Kolonat sipas lidhjes suaj: "
                        : "Kolonat u njohën: "}
                    {FUSHAT.filter((f) => fleta.titujt.kolonat[f.key] !== undefined && f.key !== "kaZbritje")
                      .map((f) => {
                        const k = fleta.titujt.kolonat[f.key];
                        const titulli = fleta.titujt.rreshti != null ? fleta.mostra[fleta.titujt.rreshti]?.[k] : "";
                        return `${f.emri} ← ${shkronjaEKolones(fleta.kolonaEPare + k)}${titulli ? ` "${titulli}"` : ""}`;
                      })
                      .join(" · ")}
                  </>
                )}
              </span>
              <Button size="sm" variant="secondary" className={fleta.titujt ? "btn-cancel text-nowrap" : "btn-save text-nowrap"} onClick={() => setLidhja(fleta)}>
                <FontAwesomeIcon icon={faTableColumns} className="me-2" />
                Lidh kolonat
              </Button>
            </div>
          )}
              <div className="ql-seksioni">
                <div className="ql-titulli-seksionit d-flex justify-content-between align-items-center gap-2">
                  <span>
                    Produktet e fletës "{fletaAktive}" · <Badge bg="primary">{produktetPerPrintim.length}</Badge> etiketa për printim
                  </span>
                  <div className="d-flex align-items-center gap-2">
                    <Form.Control size="sm" style={{ maxWidth: 180 }} placeholder="Kërko..." value={kerkimi} onChange={(e) => setKerkimi(e.target.value)} />
                    <Button size="sm" variant="secondary" className={redaktim ? "btn-cancel lb-aktiv" : "btn-cancel"} title="Ndrysho produktet këtu (vetëm për printim - Excel-i s'preket)" onClick={() => setRedaktim((r) => !r)}>
                      <FontAwesomeIcon icon={faPen} className="me-1" />
                      {redaktim ? "Mbaro" : "Ndrysho"}
                    </Button>
                    <Button variant="secondary" size="sm" className="btn-cancel text-nowrap" title="Shto një produkt që s'është në Excel" onClick={shtoProdukt}>
                      <FontAwesomeIcon icon={faPlus} className="me-1" />
                      Shto produkt
                    </Button>
                  </div>
                </div>
                {numriINdryshimeve > 0 && (
                  <div className="ql-shenim ql-shenim--info d-flex justify-content-between align-items-center gap-2 mb-2">
                    <span>
                      {numriINdryshimeve === 1
                        ? "1 produkt i ndryshuar ose i shtuar këtu - vlen vetëm për printim, Excel-i mbetet siç është."
                        : `${numriINdryshimeve} produkte të ndryshuara ose të shtuara këtu - vlejnë vetëm për printim, Excel-i mbetet siç është.`}
                    </span>
                    <button type="button" className="btn btn-link p-0 text-info lb-lidhje text-nowrap" onClick={hiqTeGjithaNdryshimet}>
                      Rikthe si në Excel
                    </button>
                  </div>
                )}
                <div ref={vendosTabelen} onScroll={matDritaren} className="sp-table-container custom-scrollbar" style={{ maxHeight: "calc(100vh - 330px)", minHeight: 240, overflowY: "auto" }}>
                  <Table hover variant="dark" size="sm" className="sp-table mb-0">
                    <thead>
                      <tr>
                        <th style={{ width: 32 }}>
                          <Form.Check
                            type="checkbox"
                            title="Zgjidh / hiq të gjitha"
                            checked={teDukshmit.length > 0 && teDukshmit.every((p) => p.gabim || !teHequrat_.has(p.nr))}
                            onChange={(e) => zgjidhTeGjitha(e.target.checked)}
                          />
                        </th>
                        <th className="text-center" style={{ width: 76 }} title="Sa etiketa të printohen për këtë produkt">
                          Kopje
                        </th>
                        <th>Rr.</th>
                        <th>Shifra</th>
                        <th>Produkti</th>
                        <th>Barkodi</th>
                        <th>Origjina</th>
                        <th className="text-end">Çmimi</th>
                        <th className="text-end">Zbritja</th>
                        <th className="text-end">Çmimi i ri</th>
                        <th style={{ width: 52 }} />
                      </tr>
                    </thead>
                    <tbody>
                      {teDukshmit.length === 0 ? (
                        <tr>
                          <td colSpan={11} className="text-center text-white-50 py-4">
                            {fleta?.eMia ? 'Shtoni produkte direkt me "Shto produkt" - ruhen në program, pa Excel.' : "Fleta nuk ka produkte."}
                          </td>
                        </tr>
                      ) : (
                        <>
                        {fillimiIRreshtave > 0 && (
                          <tr className="lb-hapesira" aria-hidden="true" style={{ height: pozitat[fillimiIRreshtave] }}>
                            <td colSpan={11} />
                          </tr>
                        )}
                        {rreshtatNeEkran.map((p) => (
                          <tr key={p.nr} data-rr="" className={`${p.gabim && !redaktim ? "opacity-50" : ""}${p.ndryshuar ? " lb-ndryshuar" : ""}`} title={p.gabim || undefined}>
                            <td>
                              <Form.Check type="checkbox" disabled={Boolean(p.gabim)} checked={!p.gabim && !teHequrat_.has(p.nr)} onChange={(e) => ndryshoZgjedhjen(p.nr, e.target.checked)} />
                            </td>
                            <td>
                              <Form.Control
                                size="sm"
                                type="number"
                                min={1}
                                max={MAKS_KOPJE}
                                className="lb-qeliza text-center"
                                style={{ width: 64 }}
                                title="Sa etiketa të printohen për këtë produkt"
                                disabled={Boolean(p.gabim) || teHequrat_.has(p.nr)}
                                value={kopjetEFletes[p.nr] ?? String(p.kopje || 1)}
                                onChange={(e) => ndryshoKopjet(p.nr, e.target.value)}
                                onBlur={(e) => e.target.value === "" && ndryshoKopjet(p.nr, "1")}
                              />
                            </td>
                            <td className="text-white-50">{p.iShtuar ? "+" : p.nr}</td>
                            {redaktim ? (
                              <>
                                <td>
                                  <Qeliza gjeresia={70} vlera={fusha(p, "code", p.code)} onNdrysho={(v) => ndryshoFushen(p, "code", v)} />
                                </td>
                                <td>
                                  <Qeliza gjeresia={210} vlera={fusha(p, "name", p.name)} placeholder="Emri i produktit" maxLength={120} onNdrysho={(v) => ndryshoFushen(p, "name", v)} />
                                </td>
                                <td>
                                  <Qeliza gjeresia={135} vlera={fusha(p, "barcode", p.barcode)} maxLength={30} onNdrysho={(v) => ndryshoFushen(p, "barcode", v)} />
                                </td>
                                <td>
                                  <Form.Select
                                    size="sm"
                                    className="lb-qeliza"
                                    style={{ width: 140 }}
                                    title="Automatike = nga prefiksi i barkodit"
                                    value={fusha(p, "origjina", p.origjinaMeDore ? p.origin : "")}
                                    onChange={(e) => ndryshoFushen(p, "origjina", e.target.value)}
                                  >
                                    <option value="">Automatike{!p.origjinaMeDore && p.origin ? ` (${emriShtetit(p.origin)})` : ""}</option>
                                    {origjinat.map((g) => (
                                      <optgroup key={g.label} label={g.label}>
                                        {g.options.map((o) => (
                                          <option key={o.value} value={o.value}>
                                            {o.label}
                                          </option>
                                        ))}
                                      </optgroup>
                                    ))}
                                  </Form.Select>
                                </td>
                                <td>
                                  <Qeliza numer gjeresia={80} className="lb-qeliza text-end" vlera={fusha(p, "qmimi", teksti(p.price))} placeholder="0.00" onNdrysho={(v) => ndryshoFushen(p, "qmimi", v)} />
                                </td>
                                <td className="text-end">{p.discount > 0 ? <span className="badge bg-danger">-{p.discount}%</span> : <span className="text-white-50">-</span>}</td>
                                <td>
                                  <Qeliza
                                    numer
                                    gjeresia={80}
                                    className="lb-qeliza text-end"
                                    vlera={fusha(p, "qmimiRi", teksti(p.qmimiPasZbritjes))}
                                    placeholder="pa zbritje"
                                    title="Çmimi me zbritje - kur është më i ulët se çmimi, etiketa del me zbritje"
                                    onNdrysho={(v) => ndryshoFushen(p, "qmimiRi", v)}
                                  />
                                </td>
                                <td>{veprimetERreshtit(p)}</td>
                              </>
                            ) : (
                              <>
                            {qelizaPrek(p, "code", p.code, p.code || <span className="lb-bosh">-</span>, { gjeresia: 80, tdKlasa: "text-white-50" })}
                            {qelizaPrek(p, "name", p.name, p.name || <span className="lb-bosh">Emri i produktit</span>, { gjeresia: 260, tdKlasa: "fw-semibold" })}
                            {qelizaPrek(p, "barcode", p.barcode, p.barcode ? <code className="text-info">{p.barcode}</code> : <span className="lb-bosh">-</span>, { gjeresia: 150 })}
                            <td
                              className="text-nowrap lb-prek"
                              title={eshteAktive(p, "origjina") ? undefined : "Kliko për ta ndryshuar"}
                              onClick={() => !eshteAktive(p, "origjina") && hapQelizen(p, "origjina", fusha(p, "origjina", p.origjinaMeDore ? p.origin : ""))}
                            >
                              {eshteAktive(p, "origjina") ? (
                                <Form.Select
                                  autoFocus
                                  size="sm"
                                  className="lb-qeliza"
                                  style={{ width: 160 }}
                                  value={fusha(p, "origjina", p.origjinaMeDore ? p.origin : "")}
                                  onChange={(e) => {
                                    ndryshoFushen(p, "origjina", e.target.value);
                                    mbyllQelizen();
                                  }}
                                  onBlur={mbyllQelizen}
                                  onKeyDown={tastetEQelizes(p)}
                                >
                                  {opsionetEOrigjinesPer(p)}
                                </Form.Select>
                              ) : p.origin ? (
                                <span className="d-inline-flex align-items-center gap-2">
                                  {flamujtUrl[p.origin] && <img src={flamujtUrl[p.origin]} alt="" width={20} height={13} style={{ borderRadius: 2 }} />}
                                  {emriShtetit(p.origin)}
                                </span>
                              ) : (
                                <span className="lb-bosh">-</span>
                              )}
                            </td>
                            {qelizaPrek(
                              p,
                              "qmimi",
                              teksti(p.price),
                              <span className={p.discount > 0 ? "text-decoration-line-through text-white-50" : p.gabim ? "lb-bosh" : "text-success fw-bold"}>{p.gabim || euro(p.price)}</span>,
                              { numer: true, gjeresia: 90, klasa: "text-end", tdKlasa: "text-end text-nowrap" }
                            )}
                            <td className="text-end">{p.discount > 0 ? <span className="badge bg-danger">-{p.discount}%</span> : <span className="text-white-50">-</span>}</td>
                            {qelizaPrek(
                              p,
                              "qmimiRi",
                              teksti(p.qmimiPasZbritjes),
                              p.discount > 0 ? <span className="text-success fw-bold">{euro(p.qmimiPasZbritjes)}</span> : <span className="lb-bosh">+ zbritje</span>,
                              { numer: true, gjeresia: 90, klasa: "text-end", tdKlasa: "text-end text-nowrap" }
                            )}
                            <td>{veprimetERreshtit(p)}</td>
                              </>
                            )}
                          </tr>
                        ))}
                        {fundiIRreshtave < teDukshmit.length && (
                          <tr className="lb-hapesira" aria-hidden="true" style={{ height: pozitat[teDukshmit.length] - pozitat[fundiIRreshtave] }}>
                            <td colSpan={11} />
                          </tr>
                        )}
                        </>
                      )}
                    </tbody>
                  </Table>
                </div>
                <div className="small text-white-50 mt-2">
                  Kliko një qelizë (shifra, emri, barkodi, origjina, çmimet) për ta ndryshuar direkt · Enter ruan, Esc anulon. Ndryshimet vlejnë vetëm për
                  printim - Excel-i s'preket.
                </div>
              </div>
              </>
            )}

            {hapi === 1 && (
              <Row className="g-4">
                <Col xl={7}>
              <div className="ql-seksioni">
                <div className="ql-titulli-seksionit d-flex justify-content-between align-items-center">
                  <span>Dizajni i etiketave</span>
                  <button type="button" className="btn btn-link p-0 text-info lb-lidhje" onClick={hapEditorin}>
                    Krijo shabllonin tuaj
                  </button>
                </div>
                <div className="ql-chips mb-2" role="tablist">
                  {tabet.map((t) => (
                    <button
                      key={t.celesi}
                      type="button"
                      role="tab"
                      aria-selected={tabiAktiv?.celesi === t.celesi}
                      className={`ql-chip ql-chip--vogel${tabiAktiv?.celesi === t.celesi ? " aktiv" : ""}`}
                      onClick={() => {
                        setTabi(t.celesi);
                        setNenTabi("");
                      }}
                    >
                      {t.emri}
                      <span className="text-white-50 ms-1">{t.celesat.length}</span>
                    </button>
                  ))}
                </div>
                {nenkategorite.length > 0 && (
                  <div className="ql-chips mb-2" role="tablist">
                    {["", ...nenkategorite].map((n) => (
                      <button key={n || "te-gjitha"} type="button" className={`ql-chip ql-chip--vogel${nenTabi === n ? " aktiv" : ""}`} onClick={() => setNenTabi(n)}>
                        {n || "Të gjitha"}
                      </button>
                    ))}
                  </div>
                )}
                <div className="ql-dizajnet lb-dizajnet">
                  {tabiAktiv?.celesi === "raft" && (
                    <div className={`ql-zgjedhja lb-auto-shabllone${meAutomatik ? " aktiv" : ""}`} role="button" tabIndex={0} onClick={() => !meAutomatik && zgjidhShabllonin(AUTO_SH)} onKeyDown={(e) => e.key === "Enter" && zgjidhShabllonin(AUTO_SH)}>
                      <div className="w-100">
                        <div className="ql-zgjedhja-emri">Automatik me shabllone</div>
                        <div className="ql-zgjedhja-pershkrimi">Shablloni juaj për çdo rast - çdo grup del në fletët e veta, njëri pas tjetrit.</div>
                        {meAutomatik && (
                          <div className="lb-auto-zgjedhjet mt-2" onClick={(e) => e.stopPropagation()}>
                            {[
                              ["klasike", "Normal"],
                              ["zbritje", "Me zbritje"],
                              ["shumice", "Me shumicë"],
                            ].map(([rasti, emri]) => (
                              <label key={rasti} className="d-flex align-items-center gap-2 small">
                                <span className="lb-auto-rasti">{emri}</span>
                                <Form.Select size="sm" value={zgjedhjetAuto[rasti] || ""} onChange={(e) => ndryshoZgjedhjenAuto(rasti, e.target.value)}>
                                  {shablloneA4.map((c) => (
                                    <option key={c} value={c}>
                                      {shabllonet[c].emri}
                                    </option>
                                  ))}
                                </Form.Select>
                                <span className="text-white-50 text-nowrap">{numriSipasRastit[rasti]}</span>
                              </label>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                  {celesatETabit.map((c) => (
                    <button key={c} type="button" className={`ql-zgjedhja${c === celesiAktiv ? " aktiv" : ""}`} onClick={() => zgjidhShabllonin(c)}>
                      <SkicaShabllonit shablloni={shabllonet[c].shablloni} />
                      <div>
                        <div className="ql-zgjedhja-emri">{shabllonet[c].emri}</div>
                        <div className="ql-zgjedhja-pershkrimi">{shabllonet[c].pershkrimi}</div>
                      </div>
                    </button>
                  ))}
                  {tabiAktiv?.celesi === TE_MIAT && tabiAktiv.celesat.length === 0 && (
                    <div className="text-white-50 small py-2">Ende asnjë shabllon i juaji. Krijoni një te "Editori".</div>
                  )}
                </div>
              </div>
                </Col>
                <Col xl={5}>{parapamjaPamja}</Col>
              </Row>
            )}

            {hapi === 2 && (
              <Row className="g-4">
                <Col xl={7}>
              {/* Opsionet në kartela të vogla (Çmimi, Etiketa, Printeri, Fleta) me chips që ndizen/fiken - jo switch-e të mëdha. */}
              <div className="lb-opsionet">
                <section className="lb-op-kartela">
                  <div className="ql-titulli-seksionit">Çmimi</div>
                  <div className="ql-chips mb-2">
                    {[
                      ["centet", <>39<sup>93</sup> €</>],
                      ["dhjetore", "39.93 €"],
                    ].map(([celesi, shembulli]) => (
                      <button key={celesi} type="button" className={`ql-chip ql-chip--vogel${opsionet.stiliQmimit === celesi ? " aktiv" : ""}`} onClick={() => ndryshoCilesimet({ stiliQmimit: celesi })}>
                        {shembulli}
                      </button>
                    ))}
                  </div>
                  <div className="ql-chips">
                    {[
                      ["shfaqEuro", "Simboli €", "Pa €, çmimi del më i madh"],
                      ["zmadhoNeVendinELire", "Sa më i madh", "Çmimi zë gjithë hapësirën bosh të etiketës (deri te skaji dhe elementet e tjera), edhe vendin e barkodit / flamurit / shtetit kur i fikni"],
                      ["numratMeTeLarte", "Numrat më të lartë", "Kur ka vend bosh sipër/poshtë çmimit, shifrat ngushtohen pak (deri 80%) dhe dalin më të larta"],
                    ].map(([celesi, emri, shpjegimi]) => (
                      <CelesiOpsionit key={celesi} emri={emri} shpjegimi={shpjegimi} ndezur={opsionet[celesi]} ndrysho={(v) => ndryshoCilesimet({ [celesi]: v })} />
                    ))}
                  </div>
                </section>

                <section className="lb-op-kartela">
                  <div className="ql-titulli-seksionit">Etiketa</div>
                  <div className="ql-chips mb-2">
                    {[
                      ["shfaqBarkodin", "Barkodi", "Vijat dhe numri i barkodit"],
                      ["shfaqFlamurin", "Flamuri", "Flamuri i shtetit të origjinës"],
                      ["shfaqShtetin", "Shteti", "Emri i shtetit të origjinës (p.sh. Holandë)"],
                      ["barkodiNeMes", "Barkodi në mes pa flamur", "Kur produkti s'ka origjinë, barkodi zbret në mes të vendit të flamurit/shtetit - çmimi s'lëviz"],
                    ].map(([celesi, emri, shpjegimi]) => (
                      <CelesiOpsionit key={celesi} emri={emri} shpjegimi={shpjegimi} ndezur={opsionet[celesi]} ndrysho={(v) => ndryshoCilesimet({ [celesi]: v })} />
                    ))}
                  </div>
                  {!formati.veqmas && (
                    <div className="d-flex align-items-center gap-2 flex-wrap">
                      <span className="small text-white-50" title="Vijat e zeza rreth etiketave, për prerje me gërshërë">
                        Vijat e prerjes:
                      </span>
                      <div className="ql-chips">
                        {[
                          [null, "Sipas shabllonit"],
                          [true, "Po"],
                          [false, "Jo"],
                        ].map(([vlera, emri]) => (
                          <button key={emri} type="button" className={`ql-chip ql-chip--vogel${opsionet.vijatEPrerjes === vlera ? " aktiv" : ""}`} onClick={() => ndryshoCilesimet({ vijatEPrerjes: vlera })}>
                            {emri}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </section>

                {/* Lloji i printerit: shumica e printerave në dyqane janë bardh e zi (parazgjedhja). */}
                <section className="lb-op-kartela">
                  <div className="ql-titulli-seksionit">Printeri</div>
                  <div className="ql-chips">
                    {[
                      [true, "Bardh e zi", "Flamujt me kontrast (shqiponja e zezë në të bardhë) dhe ngjyrat në të zezë / gri / të bardhë"],
                      [false, "Me ngjyra", "Etiketat me ngjyrat origjinale"],
                    ].map(([vlera, emri, shpjegimi]) => (
                      <button key={emri} type="button" title={shpjegimi} className={`ql-chip ql-chip--vogel${opsionet.bardhEZi === vlera ? " aktiv" : ""}`} onClick={() => ndryshoCilesimet({ bardhEZi: vlera })}>
                        {emri}
                      </button>
                    ))}
                  </div>
                  {meDate && (
                    <Form.Group className="mt-2">
                      <Form.Label className="small text-white-50 mb-1">Periudha / data në etiketë</Form.Label>
                      <Form.Control size="sm" value={data} maxLength={60} placeholder="p.sh. 01.10 – 07.10.2026" onChange={(e) => setData(e.target.value)} />
                    </Form.Group>
                  )}
                </section>

                {!formati.veqmas && (
                  <section className="lb-op-kartela lb-op-fleta">
                    <div className="ql-titulli-seksionit d-flex justify-content-between align-items-center gap-2">
                      <span>Fleta A4</span>
                      {/* Rregullimet e fletës ruhen për këtë shabllon; pa ndryshime vlen parazgjedhja e tij. */}
                      {ndryshimetERregullimit ? (
                        <button type="button" className="btn btn-link p-0 text-info lb-lidhje" title="Hapësirat, margjina dhe orientimi të parazgjedhura për këtë shabllon (sa më shumë etiketa në A4)" onClick={riktheRregullimin}>
                          Rikthe parazgjedhjen
                        </button>
                      ) : (
                        <span className="lb-lidhje text-white-50 fw-normal">parazgjedhja e shabllonit</span>
                      )}
                    </div>
                    <div className="lb-op-rreshtat">
                      <span className="small text-white-50">Orientimi</span>
                      <div className="ql-chips">
                        {[
                          ["auto", "Automatik", "Orientimi me më shumë etiketa në fletë"],
                          ["portret", "Portret", ""],
                          ["peisazh", "Peisazh", ""],
                        ].map(([vlera, emri, shpjegimi]) => (
                          <button key={vlera} type="button" title={shpjegimi || undefined} className={`ql-chip ql-chip--vogel${(rregullimi.orientimi || "auto") === vlera ? " aktiv" : ""}`} onClick={() => ndryshoRregullimin({ orientimi: vlera })}>
                            {emri}
                          </button>
                        ))}
                      </div>
                      {[
                        ["hapesiraH", "Mes kolonave", "mes kolonave"],
                        ["hapesiraV", "Mes rreshtave", "mes rreshtave"],
                        ["margjina", "Margjina", "nga skaji i letrës", MARGJINAT],
                      ].map(([celesi, emri, shpjegimi, vlerat]) => (
                        <Fragment key={celesi}>
                          <span className="small text-white-50">{emri}</span>
                          <div className="ql-chips">
                            {(vlerat || HAPESIRAT).map((mm) => (
                              <button
                                key={mm}
                                type="button"
                                title={
                                  celesi === "margjina"
                                    ? mm
                                      ? `Të paktën ${mm} mm ${shpjegimi} në çdo anë - zgjidhet orientimi me më shumë etiketa dhe rrjeta vihet në mes`
                                      : "Etiketat mund të shkojnë deri në skaj të letrës - nxë më shumë, por shumica e printerave s'printojnë 3-4 mm te skaji"
                                    : mm
                                      ? `${mm} mm bosh ${shpjegimi} - çdo etiketë mbetet me përmasat e veta`
                                      : `Etiketat ngjitur ${shpjegimi}`
                                }
                                className={`ql-chip ql-chip--vogel${opsionet[celesi] === mm ? " aktiv" : ""}`}
                                onClick={() => ndryshoRregullimin({ [celesi]: mm })}
                              >
                                {mm ? `${mm}` : "0"}
                              </button>
                            ))}
                            <span className="small text-white-50 align-self-center">mm</span>
                          </div>
                        </Fragment>
                      ))}
                    </div>
                    {plani && Math.min(plani.anash, plani.lartPoshte) < 4 && (
                      <div className="ql-shenim small mt-2 mb-0">
                        Etiketat dalin {Math.min(plani.anash, plani.lartPoshte).toFixed(1)} mm nga skaji i letrës. Shumica e printerave s'printojnë 3-5 mm te
                        skaji: zgjidhni margjinë 4-5 mm, ose kalibroni printerin te Cilësimet → Printeri.
                      </div>
                    )}
                  </section>
                )}
              </div>
                </Col>
                <Col xl={5}>{parapamjaPamja}</Col>
              </Row>
            )}

            {hapi === 3 && (
              <Row className="g-4">
                <Col xl={7}>
                  <div className="ql-seksioni">
                    <div className="ql-titulli-seksionit">Përmbledhja</div>
                    <dl className="lb-permbledhja">
                      <dt>Fleta</dt>
                      <dd>
                        {fletaAktive}
                        {fletetEBashkuara.length > 0 && <> + {fletetEBashkuara.map((f) => `"${f.emri}"`).join(", ")}</>}
                      </dd>
                      <dt>Etiketa</dt>
                      <dd>
                        {produktetPerPrintim.length}
                        {fletetEBashkuara.length === 0 && produktetPerPrintim.length !== produktet.length ? ` (${produktet.length} produkte, me kopjet)` : ""}
                      </dd>
                      <dt>Shablloni</dt>
                      <dd>{emriIShabllonit || "-"}</dd>
                      <dt>Letra</dt>
                      <dd>
                        {shablloniAktiv && plani && !formati.veqmas
                          ? `${shablloniAktiv.w} × ${shablloniAktiv.h} mm · ${plani.perFaqe} për fletë A4 (${plani.orientimi === "l" ? "peisazh" : "portret"})`
                          : shablloniAktiv
                            ? pershkrimiLetres(shablloniAktiv)
                            : "-"}
                      </dd>
                      <dt>Faqe</dt>
                      <dd>{Math.ceil(produktetPerPrintim.length / perFaqe) || 0}</dd>
                      <dt>Çmimi</dt>
                      <dd>
                        {opsionet.stiliQmimit === "dhjetore" ? "39.93" : "39⁹³"} · {opsionet.shfaqEuro ? "me €" : "pa €"} ·{" "}
                        {opsionet.shfaqBarkodin ? "me barkod" : "pa barkod"} · {opsionet.shfaqFlamurin ? "me flamur" : "pa flamur"} ·{" "}
                        {opsionet.shfaqShtetin ? "me shtet" : "pa shtet"} · {opsionet.bardhEZi ? "bardh e zi" : "me ngjyra"}
                      </dd>
                      {!formati.veqmas && (
                        <>
                          <dt>Hapësirat</dt>
                          <dd>
                            {opsionet.hapesiraH} mm horizontale · {opsionet.hapesiraV} mm vertikale · margjina min. {opsionet.margjina} mm
                            {plani && ` (reale: ${plani.anash.toFixed(1)} mm anash, ${plani.lartPoshte.toFixed(1)} mm lart/poshtë)`}
                          </dd>
                        </>
                      )}
                    </dl>
                {teprinturat.length > 0 && (
                  <div className="ql-shenim mt-2 d-flex justify-content-between align-items-center gap-2">
                    <span>
                      <FontAwesomeIcon icon={faClockRotateLeft} className="me-2" />
                      {teprinturat.length === produktet.length ? "Të gjitha" : `${teprinturat.length} nga ${produktet.length}`} etiketat janë
                      printuar njësoj më parë{iFundit ? ` (e fundit ${dataShqip(iFundit.koha)}, "${iFundit.fleta}")` : ""}.
                    </span>
                    {teprinturat.length < produktet.length && (
                      <button type="button" className="btn btn-link p-0 text-info lb-lidhje text-nowrap" onClick={hiqTePrinturat}>
                        Hiqi nga printimi
                      </button>
                    )}
                  </div>
                )}
                {meZbritje && (
                  <div className="text-white-50 small mt-2">
                    {numriMeZbritje > 0
                      ? `${numriMeZbritje} nga ${produktet.length} produkte kanë zbritje (çmimi i ri më i ulët se i rregullti).`
                      : "Asnjë produkt i kësaj flete s'ka zbritje: etiketat dalin me çmimin e rregullt."}
                  </div>
                )}
                  </div>
                </Col>
                <Col xl={5}>
                  {fletaEPare ? (
                    <div className="ql-parapamja">
                      <div className="ql-titulli-seksionit">Fleta e parë{meAutomatik ? " (produktet normale)" : ""}</div>
                      <PdfKanvasi blob={fletaEPare} gjeresia={600} emriKlases="lb-fleta-faqe" />
                    </div>
                  ) : parapamjaPamja}
                </Col>
              </Row>
            )}
          </div>

          <div className="lb-wizard-foot">
            <Button variant="secondary" className="btn-cancel" disabled={hapi === 0} onClick={() => setHapi((h) => Math.max(0, h - 1))}>
              <FontAwesomeIcon icon={faArrowLeft} className="me-2" />
              Mbrapa
            </Button>
            {arsyeja && <span className="text-white-50 small">{arsyeja}</span>}
            <div className="ms-auto">
              {hapi < HAPAT.length - 1 ? (
                <Button className="btn-save px-4" disabled={!kaEtiketa} onClick={() => setHapi((h) => h + 1)}>
                  {["Vazhdo te dizajni", "Vazhdo te opsionet", "Vazhdo te printimi"][hapi]}
                  <FontAwesomeIcon icon={faArrowRight} className="ms-2" />
                </Button>
              ) : (
              <Button className="btn-save px-4" disabled={!produktet.length || poGjenerohet || !shablloniAktiv} onClick={gjeneroPdf}>
                {poGjenerohet ? <Spinner size="sm" animation="border" className="me-2" /> : <FontAwesomeIcon icon={faFilePdf} className="me-2" />}
                Gjenero çmimoren ({produktetPerPrintim.length})
              </Button>
              )}
            </div>
          </div>
        </div>
      </div>

      <LidhKolonat
        fleta={lidhja}
        kaHarteTeRuajtur={lidhja?.titujt?.menyra === "dore"}
        onRuaj={ruajLidhjen}
        onHiq={() => hiqLidhjen(lidhja)}
        onHide={() => setLidhja(null)}
      />

      <PdfPamja pdf={pdf} kalibrimet={cilesimet.kalibrimet} titulli={`Çmimorja · ${fletaAktive}`} onHide={() => setPdf(null)} onMesazh={mesazh} onUKrye={regjistro} />

      <Modal show={pastrimi} onHide={() => setPastrimi(false)} centered className="sp-modal">
        <Modal.Header closeButton>
          <Modal.Title>
            <FontAwesomeIcon icon={faEraser} className="me-2 text-warning" />
            Të pastrohet gjithçka?
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <p className="mb-2">
            Aplikacioni kthehet si në fillim, pa Excel{skedari ? <> - mbyllet <strong>{emriSkedarit}</strong></> : ""}.
            {kaShtuaraOseNdryshime && <> Produktet e shtuara këtu, ndryshimet dhe kopjet <strong>fshihen</strong>.</>}
          </p>
          <div className="text-white-50 small">Skedari i Excel-it në disk s'preket - e hapni përsëri kur të doni.</div>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" className="btn-cancel px-4" onClick={() => setPastrimi(false)}>
            Anulo
          </Button>
          <Button className="btn-save px-4" onClick={pastroGjithcka}>
            <FontAwesomeIcon icon={faEraser} className="me-2" />
            Pastro
          </Button>
        </Modal.Footer>
      </Modal>

      <Modal show={Boolean(konfirmimi)} onHide={() => setKonfirmimi(null)} centered className="sp-modal">
        <Modal.Header closeButton>
          <Modal.Title>
            <FontAwesomeIcon icon={faClockRotateLeft} className="me-2 text-warning" />
            E njëjta çmimore është printuar më parë
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {konfirmimi && (
            <>
              <p className="mb-2">
                Këto {konfirmimi.rec.numri} etiketa - i njëjti shabllon, të njëjtat çmime dhe produkte - janë{" "}
                {konfirmimi.rec.menyra === "printim" ? "printuar" : "nxjerrë si PDF"} më <strong>{dataShqip(konfirmimi.rec.koha)}</strong>.
              </p>
              <div className="text-white-50 small">
                Fleta "{konfirmimi.rec.fleta}" · shablloni "{konfirmimi.rec.shablloni}". Të printohen përsëri?
              </div>
            </>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" className="btn-cancel px-4" onClick={() => setKonfirmimi(null)}>
            Anulo
          </Button>
          <Button
            className="btn-save px-4"
            onClick={async () => {
              const { vazhdo } = konfirmimi;
              setKonfirmimi(null);
              try {
                await vazhdo();
              } catch (err) {
                console.error("Gjenerimi i PDF-së dështoi:", err);
                mesazh("danger", "PDF-ja nuk u gjenerua.");
              }
            }}
          >
            OK, printo përsëri
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
}
