/** Counts only: never member ids, room ids or read times (#943). */
export interface PublicReceiptsReport {
  write: boolean;
  postRooms: number;
  unclassifiedRooms: number;
  messagesWithReceipts: number;
  positionsSaved: number;
  messagesCleared: number;
}
