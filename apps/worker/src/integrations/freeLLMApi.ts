/**
 * FreeLLMAPI integration for multi-agent orchestration
 */
import type { Task } from '@ct4/db';

import { Logger } from '../utils/logger.js';

// Configuration for FreeLLMAPI
interface FreeLLMApiConfig {
  apiKey: string;
  apiUrl: string;
  model: string;
}

// Response interface from FreeLLMAPI
interface FreeLLMApiResponse {
  id: string;
  status: 'success' | 'error';
  message?: string;
  data?: Record<string, unknown>;
}

// Task response from FreeLLMAPI
interface FreeLLMApiTaskResponse {
  id: string;
  status: string;
  prompt?: string;
  title?: string;
  createdAt?: string;
  updatedAt?: string;
  subTasks?: FreeLLMApiSubTaskResponse[];
}

// SubTask response from FreeLLMAPI
export interface FreeLLMApiSubTaskResponse {
  id: string;
  taskId: string;
  agent?: string;
  branch?: string;
  status: string;
  logs?: string;
  createdAt?: string;
  updatedAt?: string;
}

export class FreeLLMApiClient {
  private config: FreeLLMApiConfig;
  private logger: Logger;

  constructor(config: FreeLLMApiConfig) {
    this.config = config;
    this.logger = new Logger('FreeLLMApiClient');
  }

  /**
   * Send a task to FreeLLMAPI for processing
   */
  async sendTask(task: Task): Promise<FreeLLMApiResponse> {
    try {
      const response: Response = await fetch(`${this.config.apiUrl}/tasks`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.config.apiKey}`,
        },
        body: JSON.stringify({
          prompt: task.prompt,
          model: this.config.model,
          metadata: {
            taskId: task.id,
            title: task.title,
          },
        }),
      });

      if (!response.ok) {
        const errorData = (await response.json()) as Record<string, unknown>;
        this.logger.error(
          `FreeLLMAPI request failed: ${response.status} ${response.statusText}`,
          errorData
        );
        return {
          id: task.id,
          status: 'error',
          message: `Request failed: ${response.statusText}`,
        };
      }

      const data = (await response.json()) as Record<string, unknown>;
      this.logger.info(`Task ${task.id} sent to FreeLLMAPI`, { taskId: task.id, response: data });
      return {
        id: task.id,
        status: 'success',
        data,
      } as FreeLLMApiResponse;
    } catch (error) {
      this.logger.error(`Error sending task to FreeLLMAPI`, { error: (error as Error).message });
      return {
        id: task.id,
        status: 'error',
        message: `Network error: ${(error as Error).message}`,
      } as FreeLLMApiResponse;
    }
  }

  /**
   * Poll FreeLLMAPI for task status updates
   */
  async pollTaskStatus(
    taskId: string
  ): Promise<FreeLLMApiResponse & { data?: FreeLLMApiTaskResponse }> {
    try {
      const response: Response = await fetch(`${this.config.apiUrl}/tasks/${taskId}`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${this.config.apiKey}`,
        },
      });

      if (!response.ok) {
        const errorData = (await response.json()) as Record<string, unknown>;
        this.logger.error(
          `FreeLLMAPI poll failed: ${response.status} ${response.statusText}`,
          errorData
        );
        return {
          id: taskId,
          status: 'error',
          message: `Poll failed: ${response.statusText}`,
        } as FreeLLMApiResponse & { data?: FreeLLMApiTaskResponse };
      }

      const data = (await response.json()) as FreeLLMApiTaskResponse;
      this.logger.debug(`Task ${taskId} status polled`, { taskId, status: data.status });
      return {
        id: taskId,
        status: 'success',
        data,
      } as FreeLLMApiResponse & { data?: FreeLLMApiTaskResponse };
    } catch (error) {
      this.logger.error(`Error polling task status from FreeLLMAPI`, {
        error: (error as Error).message,
      });
      return {
        id: taskId,
        status: 'error',
        message: `Network error: ${(error as Error).message}`,
      };
    }
  }

  /**
   * Cancel a task in FreeLLMAPI
   */
  async cancelTask(taskId: string): Promise<FreeLLMApiResponse> {
    try {
      const response: Response = await fetch(`${this.config.apiUrl}/tasks/${taskId}/cancel`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.config.apiKey}`,
        },
      });

      if (!response.ok) {
        const errorData = (await response.json()) as Record<string, unknown>;
        this.logger.error(
          `FreeLLMAPI cancel failed: ${response.status} ${response.statusText}`,
          errorData
        );
        return {
          id: taskId,
          status: 'error',
          message: `Cancel failed: ${response.statusText}`,
        } as FreeLLMApiResponse;
      }

      const data = (await response.json()) as Record<string, unknown>;
      this.logger.info(`Task ${taskId} cancelled in FreeLLMAPI`, { taskId, response: data });
      return {
        id: taskId,
        status: 'success',
        data,
      } as FreeLLMApiResponse;
    } catch (error) {
      this.logger.error(`Error cancelling task in FreeLLMAPI`, { error: (error as Error).message });
      return {
        id: taskId,
        status: 'error',
        message: `Network error: ${(error as Error).message}`,
      };
    }
  }
}
