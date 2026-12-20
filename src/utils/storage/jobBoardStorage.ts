import AsyncStorage from "./appStorage";

import {
  decodeJobBoard,
  EMPTY_JOB_BOARD,
  type JobBoardData,
} from "../jobBoard/jobBoard";

const STORAGE_KEY = "electrician-toolbox:job-board:v1";

export async function loadJobBoard(): Promise<JobBoardData> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  return raw === null ? EMPTY_JOB_BOARD : decodeJobBoard(JSON.parse(raw));
}

export async function saveJobBoard(data: JobBoardData): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(decodeJobBoard(data)));
}
