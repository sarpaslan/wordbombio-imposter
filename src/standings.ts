import type { BoardDef, Boards } from "@wordbombio/sdk";

export const POINTS_BOARD = "points";

export const boards: readonly BoardDef[] = [{ id: POINTS_BOARD, name: "Total points", keep: "sum" }];

export type Scores = Pick<Boards, "submit">;
