import type { ApiHealthDto } from '@quiz-factory/shared';
import { http } from './http';

/** `GET /health` — статус PostgreSQL и Redis на стороне backend. */
export async function fetchApiHealth(): Promise<ApiHealthDto> {
  const { data } = await http.get<ApiHealthDto>('/health');
  return data;
}
