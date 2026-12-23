'use client';

import { getUserNameError, RoleColor, RoleLabel } from '@/entities/user';
import { updateUserName } from '@/features/user/actions/user-actions';
import { toast } from '@/shared/lib/toast';
import { Button, Input } from '@/shared/ui';
import { lookup } from '@/shared/utils/lookup';
import { Check, Loader2, Pencil, X } from 'lucide-react';
import type { Session } from 'next-auth';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

interface EditableUserProfileProps {
  user: Session['user'];
}

export function EditableUserProfile({ user }: EditableUserProfileProps) {
  const router = useRouter();
  const [isEditing, setIsEditing] = useState(false);
  const [name, setName] = useState(user?.name || '');
  const [error, setError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);
  const nameInputRef = useRef<HTMLInputElement>(null);

  // 編集開始で現れる入力欄へ焦点を移す。autoFocus と違い、ページ表示直後に焦点をさらわない
  useEffect(() => {
    if (isEditing) nameInputRef.current?.focus();
  }, [isEditing]);

  if (!user) return null;

  const handleSave = async () => {
    const nameError = getUserNameError(name);
    setError(nameError);
    if (nameError) return;

    setIsPending(true);
    const formData = new FormData();
    formData.append('name', name);

    const result = await updateUserName(formData);
    setIsPending(false);

    if (result.error) {
      setError(result.error);
    } else {
      toast.success('ユーザー名を変更しました');
      setIsEditing(false);
      router.refresh();
    }
  };

  const handleCancel = () => {
    setName(user.name || '');
    setError(null);
    setIsEditing(false);
  };

  return (
    <div className="flex items-center gap-3">
      {user.image ? (
        <Image
          src={user.image}
          alt={user.name || 'User Avatar'}
          width={48}
          height={48}
          className="rounded-full border border-gray-100"
        />
      ) : (
        <div className="flex h-12 w-12 items-center justify-center rounded-full border border-gray-200 bg-gray-100">
          <span className="text-text-sub text-lg font-semibold">?</span>
        </div>
      )}
      <div className="flex flex-col">
        <span
          className={`rounded-chip mb-0.5 w-fit border px-1.5 py-0.5 text-sm font-semibold ${lookup(RoleColor, user.role) ?? ''}`}
        >
          {lookup(RoleLabel, user.role) ?? user.role}
        </span>
        {isEditing ? (
          <div className="flex items-center gap-2">
            <Input
              ref={nameInputRef}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError(null);
              }}
              aria-label="ユーザー名"
              aria-invalid={error !== null}
              className="h-10 w-40 font-semibold sm:h-8"
            />
            <Button
              size="icon"
              variant="ghost"
              aria-label="ユーザー名を保存"
              className="h-8 w-8 text-green-600 hover:bg-green-50 hover:text-green-700"
              onClick={handleSave}
              disabled={isPending}
            >
              {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
            </Button>
            <Button
              size="icon"
              variant="ghost"
              aria-label="編集をキャンセル"
              className="h-8 w-8 text-red-500 hover:bg-red-50 hover:text-red-600"
              onClick={handleCancel}
              disabled={isPending}
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        ) : (
          <div className="group flex items-center gap-2">
            <span className="text-text-main text-lg leading-tight font-semibold">{user.name || '名称未設定'}</span>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setIsEditing(true)}
              className="text-text-sub hover:text-text-main"
              aria-label="名前を変更"
            >
              <Pencil className="h-4 w-4" />
            </Button>
          </div>
        )}
        {error && (
          <p role="alert" className="text-error mt-1 text-sm">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
