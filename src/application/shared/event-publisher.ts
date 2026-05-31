export interface ApplicationEvent<TPayload extends Record<string, unknown> = Record<string, unknown>> {
  name: string;
  payload: TPayload;
}

export interface ApplicationEventPublisher {
  publish<TPayload extends Record<string, unknown>>(
    event: ApplicationEvent<TPayload>,
  ): Promise<void>;
}

export class NoopApplicationEventPublisher implements ApplicationEventPublisher {
  async publish(): Promise<void> {
    // Intentionally blank during the transition away from the in-memory service bus.
  }
}
