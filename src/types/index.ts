import { Timestamp } from 'firebase/firestore';

export type PostCategory = 'article' | 'story' | 'philosophy';

export type DiscussionTag = 'thought' | 'question' | 'books' | 'life';

export type LinkCategory = 'social' | 'contact' | 'project';

export type PageRoute =
  | 'home'
  | 'articles'
  | 'stories'
  | 'philosophy'
  | 'post'
  | 'discussions'
  | 'topic'
  | 'links'
  | 'profile'
  | 'admin';

export interface Post {
  id: string;
  title: string;
  slug: string;
  category: PostCategory;
  excerpt: string;
  content: string;
  coverImage: string;
  coverCaption: string;
  featured: boolean;
  published: boolean;
  readingTimeMin: number;
  authorId: string;
  authorName: string;
  likesCount: number;
  commentsCount: number;
  createdAt: Timestamp | Date;
  updatedAt: Timestamp | Date;
  isStarter?: boolean;
}

export interface PostComment {
  id: string;
  postId: string;
  postTitle: string;
  authorId: string;
  authorName: string;
  authorAvatar: string;
  parentId: string | null;
  replyToName: string;
  content: string;
  edited: boolean;
  createdAt: Timestamp | Date;
  updatedAt: Timestamp | Date;
}

export interface UserCommentIndex {
  id: string;
  commentId: string;
  postId: string;
  postTitle: string;
  authorId: string;
  content: string;
  createdAt: Timestamp | Date;
  updatedAt: Timestamp | Date;
}

export interface Discussion {
  id: string;
  title: string;
  body: string;
  tag: DiscussionTag;
  authorId: string;
  authorName: string;
  authorAvatar: string;
  repliesCount: number;
  pinned: boolean;
  createdAt: Timestamp | Date;
  updatedAt: Timestamp | Date;
  isStarter?: boolean;
}

export interface DiscussionMessage {
  id: string;
  topicId: string;
  authorId: string;
  authorName: string;
  authorAvatar: string;
  replyToId: string | null;
  replyToName: string;
  content: string;
  createdAt: Timestamp | Date;
  updatedAt: Timestamp | Date;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  bio: string;
  avatarUrl: string;
  createdAt: Timestamp | Date;
  updatedAt: Timestamp | Date;
}

export interface PrivateUserInfo {
  uid: string;
  email: string;
  notifyOnReplies: boolean;
  createdAt: Timestamp | Date;
  updatedAt: Timestamp | Date;
}

export interface Bookmark {
  id: string;
  userId: string;
  postId: string;
  postTitle: string;
  postCategory: PostCategory;
  postExcerpt: string;
  postCoverImage: string;
  createdAt: Timestamp | Date;
}

export interface NotificationItem {
  id: string;
  recipientId: string;
  senderId: string;
  senderName: string;
  type: 'comment' | 'reply' | 'discussion_reply';
  targetType: 'post' | 'discussion';
  targetId: string;
  targetTitle: string;
  snippet: string;
  read: boolean;
  createdAt: Timestamp | Date;
}

export interface SiteSettings {
  siteTitle: string;
  siteSubtitle: string;
  heroGreeting: string;
  authorName: string;
  authorBio: string;
  authorManifesto: string;
  authorAvatar: string;
  updatedAt: Timestamp | Date;
}

export interface SiteLink {
  id: string;
  label: string;
  url: string;
  description: string;
  category: LinkCategory;
  order: number;
  active: boolean;
  createdAt: Timestamp | Date;
  updatedAt: Timestamp | Date;
}

export interface PostAttachment {
  id: string;
  postId: string;
  kind: 'image' | 'file';
  name: string;
  mimeType: string;
  sizeBytes: number;
  dataUrl: string;
  externalUrl: string;
  caption: string;
  order: number;
  authorId: string;
  createdAt: Timestamp | Date;
}

