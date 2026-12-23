'use server';

import { getUserNameError } from '@/entities/user';
import { auth } from '@/shared/config/auth';
import { db } from '@/shared/db';
import { users } from '@/shared/db/schema';
import { formString } from '@/shared/utils/form';
import { eq } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

export async function updateUserOnboarding(formData: FormData) {
  const session = await auth();
  if (!session?.user?.id) {
    throw new Error('認証されていません');
  }

  const name = formString(formData, 'name');

  const nameError = getUserNameError(name);
  if (nameError) return { error: nameError };

  try {
    await db
      .update(users)
      .set({
        name: name,
        isOnboardingCompleted: true,
      })
      .where(eq(users.id, session.user.id));
  } catch (error) {
    console.error('Failed to update user:', error);
    return { error: '保存できませんでした' };
  }

  revalidatePath('/mypage');
  redirect('/mypage');
}

export async function updateUserName(formData: FormData) {
  const session = await auth();
  if (!session?.user?.id) {
    throw new Error('認証されていません');
  }

  const name = formString(formData, 'name');

  const nameError = getUserNameError(name);
  if (nameError) return { error: nameError };

  try {
    await db
      .update(users)
      .set({
        name: name,
      })
      .where(eq(users.id, session.user.id));
  } catch (error) {
    console.error('Failed to update user:', error);
    return { error: '保存できませんでした' };
  }

  revalidatePath('/mypage');
  return { success: true };
}
