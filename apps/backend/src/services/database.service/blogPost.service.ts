import { BlogPost } from '../../database/models';
import {
  BlogPostAttributes,
  BlogPostCreationAttributes,
} from '../../interfaces';

export const listBlogPosts = async () =>
  BlogPost.findAll({ order: [['created_at', 'DESC']] });

export const listPublishedBlogPosts = async () =>
  BlogPost.findAll({
    where: { draft: false },
    order: [['published_at', 'DESC']],
  });

export const getBlogPostById = async (id: string) => BlogPost.findByPk(id);

export const getBlogPostBySlug = async (slug: string) =>
  BlogPost.findOne({ where: { slug } });

export const createBlogPost = async (post: BlogPostCreationAttributes) =>
  BlogPost.create(post);

export const updateBlogPost = async (
  id: string,
  changes: Partial<BlogPostAttributes>
) => BlogPost.update(changes, { where: { id } });

export const deleteBlogPost = async (id: string) =>
  BlogPost.destroy({ where: { id } });
