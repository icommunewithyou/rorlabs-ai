# Image text reader (OCR) files

These files are copied unchanged from the npm registry on 2026-12-06 (`npm pack --ignore-scripts`). They are served from this site so that reading a screenshot contacts no other server.
The browser loads `tesseract.min.js` and `worker.min.js`, then one of the three engine files in `core/` (picked by what the device supports), then `lang/kor.traineddata.gz` and `lang/eng.traineddata.gz`.
`tools/test/ocr.test.js` checks every file against the hash below.

| File | Bytes | SHA-256 | From | License |
|---|---|---|---|---|
| tesseract.min.js | 62961 | 000c27d9cd0def655f77b36c72a389c0ab13793aa31cb4d7aab56d09c0afbc7e | tesseract.js@7.0.0 (dist/) | Apache-2.0 |
| worker.min.js | 111307 | 576b7df7e3393e137e51849357c9adb53fe7ac1bb69bfa06cf3d61520f182c6d | tesseract.js@7.0.0 (dist/) | Apache-2.0 |
| core/tesseract-core-lstm.wasm.js | 3896484 | eef5f8b2f8e20e150680b20adaec4a60babafee3adbe8a94583c81fee46e8680 | tesseract.js-core@7.0.0 | Apache-2.0 |
| core/tesseract-core-simd-lstm.wasm.js | 3899472 | c58b46a4c796c0b8afccf77591d5b875b6896b45d402bbce8caa6f5362447b38 | tesseract.js-core@7.0.0 | Apache-2.0 |
| core/tesseract-core-relaxedsimd-lstm.wasm.js | 3905767 | 861a536cf9ef8e63cb644d57bab39c388f37f7d6b6f60024b741c5f6b39a59b3 | tesseract.js-core@7.0.0 | Apache-2.0 |
| lang/eng.traineddata.gz | 2952873 | 45b4cb346724ac1774f1c36f42f182b887bcdb28ebe63e6fff90ac41f3fcff91 | @tesseract.js-data/eng@1.0.0 (4.0.0_best_int/) | MIT (package) |
| lang/kor.traineddata.gz | 1572336 | 78c21276ab14c9bb734d83be1055d9fe5469a4e7e977c51ad385be5737e61126 | @tesseract.js-data/kor@1.0.0 (4.0.0_best_int/) | MIT (package) |

The Korean file was added on 2026-12-06 the same way (`npm pack @tesseract.js-data/kor@1.0.0 --ignore-scripts`; the package's registry integrity value was checked: `sha512-tepYhsYiRJ8E44R27MHxVteEDDLfYQxuvM6u4JlEHcCYqwpefvI5TGzoMgB67kunOvtyEJYtT5zfJ/6R6FVU9w==`). The other files are the same ones staywith.tech serves.

License texts: `tesseract.min.js.LICENSE.txt`, `worker.min.js.LICENSE.txt`, `core/LICENSE`.
To update: download the new versions the same way, replace the files, and rewrite this table.
