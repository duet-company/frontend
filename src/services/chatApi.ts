/**
 * Chat API Client
 *
 * Handles communication with the backend chat API.
 */

import axios, { AxiosInstance, AxiosError } from 'axios'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

export interface Message {
  role: 'user' | 'assistant' | 'system'
  content: string
  timestamp: string
  metadata?: Record<string, any>
}

export interface Chat {
  id: number
  user_id: number
  title: string
  messages: Message[]
  context: Record<string, any>
  status: string
  created_at: string
  updated_at: string
}

export interface SendMessageRequest {
  message: string
  chat_id?: number
  title?: string
  agent_type?: 'query' | 'design' | 'support' | 'auto'
}

export interface SendMessageResponse {
  chat_id: number
  message_id: string
  response: string
  timestamp: string
  query_result?: Record<string, any>
}

export interface ChatHistoryResponse {
  chats: Chat[]
  total: number
}

export interface MessageSuggestion {
  text: string
  icon?: string
  category?: string
}

export interface SuggestionsResponse {
  suggestions: MessageSuggestion[]
}

export interface FeedbackRequest {
  message_id: string
  rating: number
  comment?: string
}

class ChatAPIError extends Error {
  constructor(
    message: string,
    public statusCode?: number,
    public details?: any
  ) {
    super(message)
    this.name = 'ChatAPIError'
  }
}

class ChatAPI {
  private client: AxiosInstance

  constructor() {
    this.client = axios.create({
      baseURL: `${API_URL}/api/v1/chat`,
      headers: {
        'Content-Type': 'application/json',
      },
      timeout: 30000,
    })

    // Add request interceptor for auth
    this.client.interceptors.request.use(
      (config) => {
        const token = localStorage.getItem('auth_token')
        if (token) {
          config.headers.Authorization = `Bearer ${token}`
        }
        return config
      },
      (error) => Promise.reject(error)
    )

    // Add response interceptor for error handling
    this.client.interceptors.response.use(
      (response) => response,
      (error: AxiosError) => {
        if (error.response) {
          const status = error.response.status
          const data = error.response.data as any

          if (status === 401) {
            // Unauthorized - clear token and redirect to login
            localStorage.removeItem('auth_token')
            window.location.href = '/login'
          }

          throw new ChatAPIError(
            data.detail || 'An error occurred',
            status,
            data
          )
        } else if (error.request) {
          throw new ChatAPIError('No response from server', 0)
        } else {
          throw new ChatAPIError(error.message, 0)
        }
      }
    )
  }

  /**
   * Send a message (non-streaming)
   */
  async sendMessage(request: SendMessageRequest): Promise<SendMessageResponse> {
    const response = await this.client.post<SendMessageResponse>('/send', request)
    return response.data
  }

  /**
   * Send a message with streaming response using Server-Sent Events
   */
  async sendMessageStream(
    request: SendMessageRequest,
    onMessage: (content: string) => void,
    onStatus: (status: string, message?: string) => void,
    onQueryResult: (result: any) => void,
    onDone: () => void,
    onError: (error: string) => void
  ): Promise<void> {
    const token = localStorage.getItem('auth_token')

    try {
      const response = await fetch(`${API_URL}/api/v1/chat/send-stream`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify(request),
      })

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`)
      }

      const reader = response.body?.getReader()
      if (!reader) {
        throw new Error('No reader available')
      }

      const decoder = new TextDecoder()
      let buffer = ''

      while (true) {
        const { done, value } = await reader.read()

        if (done) {
          break
        }

        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop() || ''

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue

          const data = line.slice(6)
          if (!data || data === '{}') continue

          try {
            const parsed = JSON.parse(data)

            if (parsed.chat_id) {
              // Chat ID received
            } else if (parsed.message_id) {
              // Message ID received
            } else if (parsed.status) {
              onStatus(parsed.status, parsed.message)
            } else if (parsed.content) {
              onMessage(parsed.content)
            } else if (parsed.columns) {
              onQueryResult(parsed)
            } else if (parsed.error) {
              onError(parsed.error)
            } else if (parsed.row_count !== undefined) {
              onQueryResult(parsed)
            } else if (Object.keys(parsed).length === 0) {
              // Done event
              onDone()
            }
          } catch (e) {
            console.error('Error parsing SSE data:', e)
          }
        }
      }
    } catch (error) {
      onError(error instanceof Error ? error.message : 'Unknown error')
      throw error
    }
  }

  /**
   * Get chat history
   */
  async getChatHistory(skip: number = 0, limit: number = 50): Promise<ChatHistoryResponse> {
    const response = await this.client.get<ChatHistoryResponse>('/history', {
      params: { skip, limit },
    })
    return response.data
  }

  /**
   * Get a specific chat
   */
  async getChat(chatId: number): Promise<Chat> {
    const response = await this.client.get<ChatDetailResponse>(`/${chatId}`)
    return response.data.chat
  }

  /**
   * Delete a chat
   */
  async deleteChat(chatId: number): Promise<{ status: string; message: string }> {
    const response = await this.client.delete(`/${chatId}`)
    return response.data
  }

  /**
   * Get message suggestions
   */
  async getSuggestions(): Promise<SuggestionsResponse> {
    const response = await this.client.get<SuggestionsResponse>('/suggestions')
    return response.data
  }

  /**
   * Submit feedback on a message
   */
  async submitFeedback(
    chatId: number,
    feedback: FeedbackRequest
  ): Promise<{ status: string; message: string }> {
    const response = await this.client.post(`/${chatId}/feedback`, feedback)
    return response.data
  }
}

// Export singleton instance
export const chatApi = new ChatAPI()
export default chatApi
