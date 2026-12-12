import {createRequire} from 'node:module'
import {join} from 'node:path'

// Only application-defined SQL templates are translated. Parameters stay separate.
export function pgQuery(query){
  let n=0
  return query.replaceAll('INSTR(', 'STRPOS(').replaceAll('?',()=>'$'+(++n))
}
export function postgresStore(root,env){
  if(!env.DATABASE_URL)throw Error('Set DATABASE_URL for PostgreSQL.')
  const load=createRequire(join(root,'backend','postgres','package.json'))
  let pg
  try{pg=load('pg')}catch{throw Error('Install the PostgreSQL driver with npm install --prefix backend/postgres.')}
  const pool=new pg.Pool({connectionString:env.DATABASE_URL,max:4,connectionTimeoutMillis:10000})
  pool.on('error',()=>console.error('PostgreSQL connection interrupted.'))
  function sql(client){
    async function rows(q,args=[]){
      const result=await client.query(pgQuery(q),args)
      for(const row of result.rows)for(const column of result.fields)
        if(column.dataTypeID===20&&row[column.name]!=null) row[column.name]=Number(row[column.name])
      return result.rows
    }
    return {lock:' FOR UPDATE',rows,run:rows,one:async(q,a)=>(await rows(q,a))[0]}
  }
  return {
    init:ddl=>pool.query(ddl.replaceAll('MEDIUMTEXT','TEXT')),
    read:fn=>fn(sql(pool)),
    async write(fn){
      const client=await pool.connect()
      try{
        await client.query('BEGIN')
        const result=await fn(sql(client))
        await client.query('COMMIT')
        return result
      }catch(error){
        await client.query('ROLLBACK')
        throw error
      }finally{client.release()}
    },
    close:()=>pool.end()
  }
}
