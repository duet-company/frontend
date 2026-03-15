'use client'

import React, { useState, useRef, useEffect } from 'react'
import ReactMarkdown from 'react-markdown'
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter'
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism'
import chatApi, {
  Message,
  Chat,
  MessageSuggestion,
} from '@/services/chatApi'

type AgentType = 'query' | 'design' | 'support' | 'auto'

interface ChatProps {
  chatId: number | null
  onChatChange: (chatId: number) => void
}

export default function Chat({ chatId, onChatChange }: ChatProps) {
  const [messages, setMessages] = useState<Message[]>([])
  const [inputValue, setInputValue] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [currentResponse, setCurrentResponse] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [suggestions, setSuggestions] = useState<MessageSuggestion[]>([])
  const [showSuggestions, setShowSuggestions] = useState(true)
  const [selectedAgent, setSelectedAgent] = useState<AgentType>('auto')
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  // Load suggestions on mount
  useEffect(() => {
    loadSuggestions()
  }, [])

  // Scroll to bottom when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, currentResponse])

  const loadSuggestions = async () => {
    try {
      const response = await chatApi.getSuggestions()
      setSuggestions(response.suggestions)
    } catch (err) {
      console.error('Failed to load suggestions:', err)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!inputValue.trim() || isLoading) return

    const userMessage = inputValue.trim()
    setInputValue('')
    setShowSuggestions(false)
    setError(null)
    setCurrentResponse('')

    // Add user message
    const newUserMessage: Message = {
      role: 'user',
      content: userMessage,
      timestamp: new Date().toISOString(),
    }
    setMessages((prev) => [...prev, newUserMessage])

    setIsLoading(true)

    try {
      let fullResponse = ''

      await chatApi.sendMessageStream(
        {
          message: userMessage,
          chat_id: chatId || undefined,
          agent_type: selectedAgent,
        },
        // onMessage
        (content: string) => {
          fullResponse += content
          setCurrentResponse(fullResponse)
        },
        // onStatus
        (status: string, message?: string) => {
          console.log('Status:', status, message)
        },
        // onQueryResult
        (result: any) => {
          console.log('Query result:', result)
        },
        // onDone
        () => {
          setIsLoading(false)

          const assistantMessage: Message = {
            role: 'assistant',
            content: fullResponse,
            timestamp: new Date().toISOString(),
            metadata: { agent_type: selectedAgent },
          }

          setMessages((prev) => [...prev, assistantMessage])
          setCurrentResponse('')

          // If new chat, update chatId
          if (!chatId) {
            // We'll get the chatId from the SSE stream
            // For now, just keep it as is
          }
        },
        // onError
        (errorMessage: string) => {
          setIsLoading(false)
          setError(errorMessage)
          setCurrentResponse('')
        }
      )
    } catch (err) {
      setIsLoading(false)
      setError(err instanceof Error ? err.message : 'Failed to send message')
    }
  }

  const handleSuggestionClick = (suggestion: MessageSuggestion) => {
    setInputValue(suggestion.text)
    inputRef.current?.focus()
  }

  const renderMessage = (message: Message) => {
    const isUser = message.role === 'user'
    const agentType = message.metadata?.agent_type as AgentType | undefined

    const getAgentBadge = (type?: AgentType) => {
      if (!type || type === 'auto') return null
      const badges = {
        query: { label: 'Query Agent', icon: '📊', color: 'bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300' },
        design: { label: 'Design Agent', icon: '🏗️', color: 'bg-orange-100 text-orange-700 dark:bg-orange-900 dark:text-orange-300' },
        support: { label: 'Support Agent', icon: '❓', color: 'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300' },
      }
      const badge = badges[type]
      return (
        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium mb-2 ${badge.color}`}>
          {badge.icon} {badge.label}
        </span>
      )
    }

    return (
      <div
        key={message.timestamp}
        className={`flex ${isUser ? 'justify-end' : 'justify-start'} mb-4`}
      >
        <div
          className={`max-w-[80%] rounded-2xl px-4 py-3 ${
            isUser
              ? 'bg-blue-500 text-white rounded-br-md'
              : 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-bl-md shadow-md'
          }`}
        >
          {!isUser && agentType && getAgentBadge(agentType)}
          {isUser ? (
            <p className="whitespace-pre-wrap">{message.content}</p>
          ) : (
            <div className="prose prose-sm dark:prose-invert max-w-none">
              <ReactMarkdown
                components={{
                  code({ node, inline, className, children, ...props }) {
                    const match = /language-(\w+)/.exec(className || '')
                    return !inline && match ? (
                      <SyntaxHighlighter
                        style={vscDarkPlus}
                        language={match[1]}
                        PreTag="div"
                        {...props}
                      >
                        {String(children).replace(/\n$/, '')}
                      </SyntaxHighlighter>
                    ) : (
                      <code
                        className="bg-slate-100 dark:bg-slate-700 px-1 py-0.5 rounded"
                        {...props}
                      >
                        {children}
                      </code>
                    )
                  },
                }}
              >
                {message.content}
              </ReactMarkdown>
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-5xl mx-auto p-4 h-screen flex flex-col">
      {/* Header */}
      <div className="mb-4">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 mb-1">
          AI Data Assistant
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mb-3">
          Ask questions about your data using natural language
        </p>

        {/* Agent Selection */}
        <div className="flex items-center gap-3 mb-2">
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Select Agent:
          </label>
          <select
            value={selectedAgent}
            onChange={(e) => setSelectedAgent(e.target.value as AgentType)}
            disabled={isLoading}
            className="px-3 py-1.5 bg-white dark:bg-slate-700 border border-slate-300 dark:border-slate-600 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-slate-900 dark:text-slate-100"
          >
            <option value="auto">🤖 Auto (Smart Detection)</option>
            <option value="query">📊 Query Agent (Data Queries)</option>
            <option value="design">🏗️ Design Agent (Platform Design)</option>
            <option value="support">❓ Support Agent (Help & Support)</option>
          </select>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {selectedAgent === 'auto' ? 'AI will detect the right agent automatically' :
             selectedAgent === 'query' ? 'Ask questions about your data' :
             selectedAgent === 'design' ? 'Design and deploy data infrastructure' :
             'Get help and support'}
          </span>
        </div>
      </div>

      {/* Messages Container */}
      <div className="flex-1 overflow-y-auto mb-4 rounded-xl bg-white dark:bg-slate-800 shadow-lg p-4 custom-scrollbar">
        {messages.length === 0 && !isLoading && !currentResponse ? (
          <div className="flex flex-col items-center justify-center h-full text-slate-500 dark:text-slate-400">
            <div className="text-6xl mb-4">💬</div>
            <h2 className="text-xl font-semibold mb-2">Start a conversation</h2>
            <p className="text-sm mb-4">
              Ask me anything about your data
            </p>

            {/* Suggestions */}
            {showSuggestions && suggestions.length > 0 && (
              <div className="w-full max-w-2xl">
                <p className="text-xs uppercase tracking-wider mb-3 text-center text-slate-400 dark:text-slate-500">
                  {selectedAgent === 'auto' ? 'Suggested questions (all agents)' :
                   selectedAgent === 'query' ? 'Suggested questions (Query Agent)' :
                   selectedAgent === 'design' ? 'Suggested questions (Design Agent)' :
                   'Suggested questions (Support Agent)'}
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {suggestions
                    .filter(suggestion => selectedAgent === 'auto' || suggestion.category === selectedAgent)
                    .map((suggestion, index) => (
                      <button
                        key={index}
                        onClick={() => handleSuggestionClick(suggestion)}
                        className="flex items-center gap-2 p-3 text-left text-sm bg-slate-50 dark:bg-slate-700 hover:bg-slate-100 dark:hover:bg-slate-600 rounded-lg transition-colors"
                      >
                        <span className="text-lg">{suggestion.icon}</span>
                        <span className="text-slate-700 dark:text-slate-200">
                          {suggestion.text}
                        </span>
                      </button>
                    ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            {messages.map((message) => renderMessage(message))}

            {/* Current streaming response */}
            {currentResponse && (
              <div className="flex justify-start mb-4">
                <div className="max-w-[80%] rounded-2xl px-4 py-3 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-bl-md shadow-md">
                  <div className="prose prose-sm dark:prose-invert max-w-none">
                    <ReactMarkdown
                      components={{
                        code({ node, inline, className, children, ...props }) {
                          const match = /language-(\w+)/.exec(className || '')
                          return !inline && match ? (
                            <SyntaxHighlighter
                              style={vscDarkPlus}
                              language={match[1]}
                              PreTag="div"
                              {...props}
                            >
                              {String(children).replace(/\n$/, '')}
                            </SyntaxHighlighter>
                          ) : (
                            <code
                              className="bg-slate-100 dark:bg-slate-700 px-1 py-0.5 rounded"
                              {...props}
                            >
                              {children}
                            </code>
                          )
                        },
                      }}
                    >
                      {currentResponse}
                    </ReactMarkdown>
                  </div>
                </div>
              </div>
            )}

            {/* Loading indicator */}
            {isLoading && !currentResponse && (
              <div className="flex justify-start mb-4">
                <div className="bg-white dark:bg-slate-800 rounded-2xl rounded-bl-md px-4 py-3 shadow-md">
                  <div className="flex items-center gap-2">
                    <div className="flex space-x-1">
                      <div className="w-2 h-2 bg-blue-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
                      <div className="w-2 h-2 bg-blue-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
                      <div className="w-2 h-2 bg-blue-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
                    </div>
                    <span className="text-sm text-slate-600 dark:text-slate-400">Thinking...</span>
                  </div>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        )}
      </div>

      {/* Error message */}
      {error && (
        <div className="mb-4 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg">
          <p className="text-sm text-red-800 dark:text-red-200">{error}</p>
        </div>
      )}

      {/* Input Form */}
      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          ref={inputRef}
          type="text"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          placeholder={
            messages.length === 0
              ? 'Try: "Show me the top 10 records"'
              : 'Type your message...'
          }
          disabled={isLoading}
          className="flex-1 px-4 py-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500"
        />
        <button
          type="submit"
          disabled={isLoading || !inputValue.trim()}
          className="px-6 py-3 bg-blue-500 hover:bg-blue-600 disabled:bg-slate-300 dark:disabled:bg-slate-600 text-white rounded-xl font-medium transition-colors disabled:cursor-not-allowed"
        >
          {isLoading ? 'Sending...' : 'Send'}
        </button>
      </form>
    </div>
  )
}
