import axios from 'axios';
import sanitizeHtml from 'sanitize-html';
import { env } from '../config';

export const BLOG_MEDIA_PATH = '/api/blog/media/';
export const BLOG_MEDIA_FILE = /^[a-z0-9-]+\.(jpg|png|webp|gif)$/;

const MEDIA_HOST = /https?:\/\/[^\s"'<>]+?(?=\/api\/blog\/media\/)/g;

export const stripMediaHost = (value: string) => value.replace(MEDIA_HOST, '');

export const sanitizePostBody = (html: string) =>
  sanitizeHtml(stripMediaHost(html), {
    allowedTags: [
      'p', 'br', 'hr', 'h2', 'h3', 'h4', 'strong', 'b', 'em', 'i', 'u', 's',
      'blockquote', 'ul', 'ol', 'li', 'a', 'img', 'code', 'pre',
    ],
    allowedAttributes: {
      a: ['href', 'target', 'rel'],
      img: ['src', 'alt', 'title', 'width', 'height'],
    },
    allowedSchemes: ['http', 'https', 'mailto'],
    exclusiveFilter: frame => frame.tag === 'img' && !frame.attribs['src'],
  });

export const slugify = (title: string) =>
  title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120)
    .replace(/-+$/, '');

export const requestWebRebuild = async (): Promise<
  'requested' | 'not_configured' | 'failed'
> => {
  if (!env.webDeployHookUrl) return 'not_configured';
  try {
    await axios.post(env.webDeployHookUrl);
    return 'requested';
  } catch (error) {
    console.error('Website rebuild request failed:', (error as Error).message);
    return 'failed';
  }
};
