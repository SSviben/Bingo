import { blogService, mediaUrl } from '@/services/blogService';
import Image from '@tiptap/extension-image';
import Link from '@tiptap/extension-link';
import { Editor, EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import {
  Bold,
  Heading2,
  Heading3,
  ImagePlus,
  Italic,
  Link as LinkIcon,
  List,
  ListOrdered,
  Quote,
  Redo2,
  Undo2,
} from 'lucide-react';
import React, { useRef, useState } from 'react';

interface RichTextEditorProps {
  content: string;
  onChange: (html: string) => void;
}

interface Tool {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  isActive?: (editor: Editor) => boolean;
  run: (editor: Editor) => void;
}

const editLink = (editor: Editor) => {
  const current = editor.getAttributes('link').href ?? '';
  const href = prompt('Link address (leave empty to remove the link)', current);
  if (href === null) return;
  const chain = editor.chain().focus().extendMarkRange('link');
  if (href.trim()) {
    chain.setLink({ href: href.trim() }).run();
  } else {
    chain.unsetLink().run();
  }
};

const TOOLS: Tool[] = [
  {
    label: 'Bold',
    icon: Bold,
    isActive: editor => editor.isActive('bold'),
    run: editor => editor.chain().focus().toggleBold().run(),
  },
  {
    label: 'Italic',
    icon: Italic,
    isActive: editor => editor.isActive('italic'),
    run: editor => editor.chain().focus().toggleItalic().run(),
  },
  {
    label: 'Heading',
    icon: Heading2,
    isActive: editor => editor.isActive('heading', { level: 2 }),
    run: editor => editor.chain().focus().toggleHeading({ level: 2 }).run(),
  },
  {
    label: 'Sub-heading',
    icon: Heading3,
    isActive: editor => editor.isActive('heading', { level: 3 }),
    run: editor => editor.chain().focus().toggleHeading({ level: 3 }).run(),
  },
  {
    label: 'Bullet list',
    icon: List,
    isActive: editor => editor.isActive('bulletList'),
    run: editor => editor.chain().focus().toggleBulletList().run(),
  },
  {
    label: 'Numbered list',
    icon: ListOrdered,
    isActive: editor => editor.isActive('orderedList'),
    run: editor => editor.chain().focus().toggleOrderedList().run(),
  },
  {
    label: 'Quote',
    icon: Quote,
    isActive: editor => editor.isActive('blockquote'),
    run: editor => editor.chain().focus().toggleBlockquote().run(),
  },
  {
    label: 'Link',
    icon: LinkIcon,
    isActive: editor => editor.isActive('link'),
    run: editLink,
  },
];

const HISTORY_TOOLS: Tool[] = [
  {
    label: 'Undo',
    icon: Undo2,
    run: editor => editor.chain().focus().undo().run(),
  },
  {
    label: 'Redo',
    icon: Redo2,
    run: editor => editor.chain().focus().redo().run(),
  },
];

const TOOL_BUTTON =
  'p-2 rounded-md text-gray-very-dark hover:bg-gray-light disabled:opacity-50';

const RichTextEditor: React.FC<RichTextEditorProps> = ({ content, onChange }) => {
  const fileInput = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3] } }),
      Link.configure({ openOnClick: false }),
      Image,
    ],
    content,
    editorProps: {
      attributes: {
        class: 'prose max-w-none min-h-[420px] px-4 py-3 focus:outline-none',
      },
    },
    onUpdate: ({ editor: current }) => onChange(current.getHTML()),
  });

  if (!editor) return null;

  const handleImage = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setUploadError(null);
    setIsUploading(true);
    try {
      const src = mediaUrl(await blogService.uploadImage(file));
      const alt = prompt('Describe the image for screen readers and Google') ?? '';
      if (src) editor.chain().focus().setImage({ src, alt }).run();
    } catch (failure) {
      setUploadError(
        failure instanceof Error ? failure.message : 'The image upload failed'
      );
    } finally {
      setIsUploading(false);
    }
  };

  const renderTool = ({ label, icon: Icon, isActive, run }: Tool) => (
    <button
      key={label}
      type="button"
      title={label}
      aria-label={label}
      onClick={() => run(editor)}
      className={`${TOOL_BUTTON} ${isActive?.(editor) ? 'bg-bingo-mint' : ''}`}
    >
      <Icon className="w-4 h-4" />
    </button>
  );

  return (
    <div className="border border-gray-light-medium rounded-md bg-white">
      <div className="flex flex-wrap items-center gap-1 px-2 py-2 border-b border-gray-light-medium sticky top-0 bg-white z-10 rounded-t-md">
        {TOOLS.map(renderTool)}
        <button
          type="button"
          title="Insert image"
          aria-label="Insert image"
          disabled={isUploading}
          onClick={() => fileInput.current?.click()}
          className={TOOL_BUTTON}
        >
          <ImagePlus className="w-4 h-4" />
        </button>
        <span className="w-px h-5 bg-gray-light-medium mx-1" />
        {HISTORY_TOOLS.map(renderTool)}
        {isUploading && (
          <span className="text-xs text-text-secondary ml-2">Uploading image...</span>
        )}
        {uploadError && <span className="text-xs text-error ml-2">{uploadError}</span>}
      </div>
      <input
        ref={fileInput}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        onChange={handleImage}
      />
      <EditorContent editor={editor} />
    </div>
  );
};

export default RichTextEditor;
