'use client'

import { useState } from 'react'
import Chat from '@/components/Chat'

export default function ChatPage() {
  const [chatId, setChatId] = useState<number | null>(null)

  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-900 dark:to-slate-800">
      <Chat chatId={chatId} onChatChange={setChatId} />
    </main>
  )
}
