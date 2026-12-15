import {api} from './useListings';

export async function request(path, data) {
  const photo = path === 'photo';
  const response = await fetch(api + '/api/' + path, {
    credentials:'include',
    method:data ? 'POST' : 'GET',
    headers:data ? {'Content-Type':photo?'image/jpeg':'application/json','X-Dar-Request':'1'} : {},
    body:photo ? data : data ? JSON.stringify(data) : undefined
  });
  if (response.status === 401 && path === 'messages') return null;
  if (!response.ok) {
    const result = await response.json().catch(()=>null);
    throw Error(result?.error || (response.status===413 ? 'Photos trop volumineuses.' : 'Action impossible. Réessayez.'));
  }
  return response.json();
}
