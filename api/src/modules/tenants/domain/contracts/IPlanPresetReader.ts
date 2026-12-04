/** JSON cru das chaves gravadas no preset de um plano: chave sem linha fica de fora, `null` é o JSON null explícito. */
export type PlanPresetSnapshot = Record<string, unknown>;

/**
 * Leitura dos presets gravados (`plan_entitlement_presets`), o que a concessão do plano aplica à conta. Sem dado de
 * conta. Quem interpreta ausente/`null` é a regra de cada produto.
 */
export interface IPlanPresetReader {
  /** Por plano, só as chaves pedidas que têm linha; plano sem linha fica de fora. */
  snapshots(planSlugs: readonly string[], keys: readonly string[]): Promise<Record<string, PlanPresetSnapshot>>;
}
