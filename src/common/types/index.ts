export interface EventEnvelope {
  id: string;           
  type: string;         
  tenantId: string;
  version: string;     
  createdAt: string;  
  data: Record<string, any>; 
}

export interface DeliveryJobData {
  deliveryId: string;
  subscriptionId: string;
  tenantId: string;
  eventId: string;
  eventType: string;
  payload: EventEnvelope;
  attempt: number;
}

export interface DeliveryResult {
  success: boolean;
  statusCode?: number;
  durationMs: number;
  error?: string;
}
