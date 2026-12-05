import type { Timestamp } from "firebase/firestore";

export type FriendRequestStatus = "pending" | "accepted" | "declined";

export interface FriendRequest {
  id: string;
  senderId: string;
  recipientId: string;
  senderUsername: string;
  recipientUsername: string;
  senderInviteCode: string;
  recipientInviteCode: string;
  friendshipId: string;
  status: FriendRequestStatus;
  createdAt: Timestamp | null;
}

export interface FriendConnection {
  id: string;
  friendId: string;
  username: string;
  inviteCode: string;
  createdAt: Timestamp | null;
}
