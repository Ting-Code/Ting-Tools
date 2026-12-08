import { fetchIndexPeLg, fetchIndexPbLg, fetchMarketPeLg } from '../legu.js';
async function main() {
  try {
    const pe = await fetchIndexPeLg('沪深300');
    console.log('index pe', pe.length, pe.at(-1));
    const pb = await fetchIndexPbLg('沪深300');
    console.log('index pb', pb.length, pb.at(-1));
    const mpe = await fetchMarketPeLg('科创版');
    console.log('star pe', mpe.length, mpe.at(-1));
  } catch (e) {
    console.error('LEGU_FAIL', e instanceof Error ? e.message : e);
    process.exitCode = 1;
  }
}
main();
