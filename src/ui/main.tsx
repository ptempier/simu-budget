import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { FiletErreur } from "./components/FiletErreur";
import { CATALOGUE, PROGRAMMES, chargerPrecalc, leviersRequis, lecteurHttp } from "../data";
import "./styles.css";

// Résultats OpenFisca précalculés : seuls les leviers utilisés par une mesure connue sont téléchargés,
// avant le premier rendu (quelques Ko), plus la description des déciles (onglet Ménages). En cas d'échec, les mesures concernées valent 0 et l'interface le signale.
const mesures = [...PROGRAMMES.flatMap((p) => p.mesures), ...CATALOGUE];
chargerPrecalc([...leviersRequis(mesures), "deciles"], lecteurHttp(import.meta.env.BASE_URL)).finally(() =>
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <FiletErreur>
        <App />
      </FiletErreur>
    </StrictMode>,
  ),
);
