// La UI vive en el Shell persistente (layout). Esta ruta existe solo para links duros y NO debe
// renderizar contenido. La misma página que /entidad/[slug]: la redirección de un slug viejo saca el prefijo del
// node_type del nodo dueño, así que una sola implementación sirve para las dos rutas.
export { default } from '../../entidad/[slug]/page'
