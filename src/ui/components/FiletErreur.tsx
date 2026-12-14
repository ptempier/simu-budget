import { Component, type ReactNode } from "react";

/** Filet d'erreur : une exception de rendu (lien partagé corrompu, mesure inconnue…) affiche un message, pas une page blanche. */
export class FiletErreur extends Component<{ children: ReactNode }, { erreur: Error | null }> {
  state = { erreur: null as Error | null };
  static getDerivedStateFromError(erreur: Error) {
    return { erreur };
  }
  render() {
    if (!this.state.erreur) return this.props.children;
    return (
      <main className="app filet-erreur">
        <h1>Simu-Budget</h1>
        <p>Le scénario n'a pas pu être affiché : {this.state.erreur.message}</p>
        <p>Le lien utilisé est peut-être ancien ou incomplet.</p>
        <button onClick={() => { window.location.hash = ""; window.location.reload(); }}>Repartir de la situation de référence</button>
      </main>
    );
  }
}
