/** Petit cache LRU (les entrées les moins récemment utilisées sont évincées en premier). Pur, sans dépendance. */
export class CacheLRU<V> {
  private m = new Map<string, V>();
  succes = 0;
  echecs = 0;
  constructor(private capacite: number) {}
  get(cle: string, calcul: () => V): V {
    const v = this.m.get(cle);
    if (v !== undefined) {
      this.succes++;
      this.m.delete(cle);
      this.m.set(cle, v); // remonte en tête
      return v;
    }
    this.echecs++;
    const nv = calcul();
    this.m.set(cle, nv);
    if (this.m.size > this.capacite) this.m.delete(this.m.keys().next().value as string);
    return nv;
  }
  get taille(): number {
    return this.m.size;
  }
}
